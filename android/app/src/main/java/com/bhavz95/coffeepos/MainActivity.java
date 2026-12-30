package com.bhavz95.coffeepos;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.FrameLayout;
import java.util.ArrayList;
import java.util.List;

/** Shows the barista screen of the web app. New orders in the background come from OrderService. */
public class MainActivity extends Activity {
    static volatile boolean visible;

    private WebView web;
    private AlertDialog dialog;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("app", MODE_PRIVATE);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setVisibility(View.INVISIBLE);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " CoffeePOS/2"); // shows the speaker button
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            private boolean failed;

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                failed = false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if ("coffeepos".equals(r.getUrl().getScheme())) {
                    pickSpeaker();
                    return true;
                }
                String host = Uri.parse(prefs(MainActivity.this).getString("url", "")).getHost();
                return !("https".equals(r.getUrl().getScheme()) && r.getUrl().getHost() != null
                        && r.getUrl().getHost().equalsIgnoreCase(host));
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) fail("No connection");
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                if (r.isForMainFrame()) fail("Not found");
            }

            private void fail(String why) {
                failed = true;
                web.setVisibility(View.INVISIBLE);
                askAddress(why);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (failed) return;
                web.setVisibility(View.VISIBLE);
                showSpeaker();
                if (visible) startForegroundService(new Intent(MainActivity.this, OrderService.class));
            }
        });
        setContentView(web);

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
        open();
    }

    private void open() {
        String url = prefs(this).getString("url", "");
        if (url.isEmpty()) askAddress(null);
        else web.loadUrl(url + "/barista");
    }

    private void askAddress(String problem) {
        if (isFinishing() || (dialog != null && dialog.isShowing())) return;
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine();
        input.setHint("your-app.vercel.app");
        input.setText(prefs(this).getString("url", "").replace("https://", ""));
        int pad = Math.round(22 * getResources().getDisplayMetrics().density);
        FrameLayout box = new FrameLayout(this);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(input);
        dialog = new AlertDialog.Builder(this)
                .setTitle(problem == null ? "Web address" : problem)
                .setView(box)
                .setCancelable(false)
                .setPositiveButton("Connect", (d, w) -> {
                    String host = input.getText().toString().trim()
                            .replaceFirst("(?i)^https?://", "").replaceFirst("/.*$", "");
                    prefs(this).edit().putString("url", host.isEmpty() ? "" : "https://" + host).apply();
                    d.dismiss();
                    web.post(this::open);
                })
                .create();
        dialog.show();
    }

    private void showSpeaker() {
        web.evaluateJavascript("document.body.classList.toggle('speaking', " + !Announcer.chosen(this).isEmpty() + ")", null);
    }

    private void pickSpeaker() {
        if (isFinishing() || (dialog != null && dialog.isShowing())) return;
        List<Speakers.Found> found = new ArrayList<>();
        found.add(null);
        ArrayAdapter<String> names = new ArrayAdapter<>(this, android.R.layout.simple_list_item_single_choice);
        names.add("Off");
        String now = Announcer.chosen(this);
        dialog = new AlertDialog.Builder(this)
                .setTitle("Speaker")
                .setSingleChoiceItems(names, now.isEmpty() ? 0 : -1, (d, i) -> {
                    Speakers.Found f = found.get(i);
                    Announcer.choose(this, f);
                    showSpeaker();
                    if (f != null) startForegroundService(new Intent(this, OrderService.class).putExtra("say", "Coffee orders on"));
                    d.dismiss();
                })
                .create();
        Speakers search = new Speakers(this, f -> {
            for (Speakers.Found old : found) if (old != null && old.id.equals(f.id)) return;
            found.add(f);
            names.add(f.name);
            if (f.id.equals(now)) dialog.getListView().setItemChecked(found.size() - 1, true);
        });
        dialog.setOnDismissListener(d -> search.stop());
        dialog.show();
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
    }

    @Override
    protected void onStop() {
        visible = false;
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (dialog != null) dialog.dismiss();
        web.destroy();
        super.onDestroy();
    }
}
