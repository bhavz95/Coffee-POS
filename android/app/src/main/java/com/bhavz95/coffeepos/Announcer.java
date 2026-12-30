package com.bhavz95.coffeepos;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.widget.Toast;
import java.io.File;
import java.nio.file.Files;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/** Says things out loud on the chosen speaker, one after another. */
final class Announcer {
    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService line = Executors.newSingleThreadExecutor();
    private final AtomicInteger waiting = new AtomicInteger();
    private TextToSpeech voice;
    private Cast.Music music; // cut off by an announcement, to put back after the last one

    Announcer(Context c) {
        context = c.getApplicationContext();
    }

    static void choose(Context c, Speakers.Found f) {
        SharedPreferences.Editor e = MainActivity.prefs(c).edit();
        if (f == null) e.remove("speaker");
        else e.putString("speaker", f.id).putString("speakerHost", f.host).putInt("speakerPort", f.port);
        e.apply();
    }

    static String chosen(Context c) {
        return MainActivity.prefs(c).getString("speaker", "");
    }

    void say(String words) {
        if (chosen(context).isEmpty() || line.isShutdown()) return;
        waiting.incrementAndGet();
        line.execute(() -> {
            try {
                byte[] wav = Cast.padded(record(words), 500);
                try {
                    cast(wav);
                } catch (Exception first) {
                    // The router may have given the speaker a new address.
                    Log.w("CoffeePOS", "Speaker did not answer, looking for it again", first);
                    find();
                    cast(wav);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (Exception e) {
                Log.w("CoffeePOS", "Could not announce", e);
                toast("Speaker not reached");
            }
            if (waiting.decrementAndGet() == 0) resume();
        });
    }

    private void resume() {
        Cast.Music m = music;
        music = null;
        if (m == null || Thread.currentThread().isInterrupted()) return;
        SharedPreferences p = MainActivity.prefs(context);
        try {
            Cast.resume(p.getString("speakerHost", ""), p.getInt("speakerPort", 8009), m);
        } catch (Exception e) {
            Log.w("CoffeePOS", "Could not restart the music in " + m.app, e);
            toast("Music didn't restart");
        }
    }

    private void toast(String text) {
        main.post(() -> Toast.makeText(context, text, Toast.LENGTH_LONG).show());
    }

    private void cast(byte[] wav) throws Exception {
        SharedPreferences p = MainActivity.prefs(context);
        Cast.play(p.getString("speakerHost", ""), p.getInt("speakerPort", 8009), wav, m -> music = m);
    }

    private void find() throws Exception {
        String id = chosen(context);
        CompletableFuture<Speakers.Found> hit = new CompletableFuture<>();
        Speakers[] search = new Speakers[1];
        main.post(() -> search[0] = new Speakers(context, f -> {
            if (f.id.equals(id)) hit.complete(f);
        }));
        try {
            Speakers.Found f = hit.get(8, TimeUnit.SECONDS);
            if (id.equals(chosen(context))) choose(context, f);
        } finally {
            main.post(() -> {
                if (search[0] != null) search[0].stop();
            });
        }
    }

    private byte[] record(String words) throws Exception {
        if (voice == null) {
            CompletableFuture<Integer> ready = new CompletableFuture<>();
            TextToSpeech t = new TextToSpeech(context, ready::complete);
            if (ready.get(10, TimeUnit.SECONDS) != TextToSpeech.SUCCESS) {
                t.shutdown();
                throw new IllegalStateException("No voice on this phone");
            }
            voice = t;
        }
        CompletableFuture<Boolean> done = new CompletableFuture<>();
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { done.complete(true); }
            @Override public void onError(String id) { done.complete(false); }
        });
        File file = File.createTempFile("say", ".wav", context.getCacheDir());
        try {
            if (voice.synthesizeToFile(words, new Bundle(), file, "say") != TextToSpeech.SUCCESS
                    || !done.get(15, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Could not make the sound");
            }
            return Files.readAllBytes(file.toPath());
        } finally {
            file.delete();
        }
    }

    void close() {
        line.shutdownNow();
        if (voice != null) voice.shutdown();
    }
}
