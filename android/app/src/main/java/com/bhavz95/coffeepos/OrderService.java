package com.bhavz95.coffeepos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** Checks for new orders while the app is in the background. Swipe the app away to stop it. */
public class OrderService extends Service {
    private static final int ONGOING = 1;
    private volatile boolean running;
    private Thread thread;
    private PowerManager.WakeLock lock;
    private NotificationManager notes;

    @Override
    public void onCreate() {
        super.onCreate();
        notes = getSystemService(NotificationManager.class);
        notes.createNotificationChannel(new NotificationChannel("status", "Listening", NotificationManager.IMPORTANCE_LOW));
        NotificationChannel orders = new NotificationChannel("orders", "New orders", NotificationManager.IMPORTANCE_HIGH);
        orders.enableVibration(true);
        notes.createNotificationChannel(orders);
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "coffeepos:orders");
        lock.acquire(12 * 60 * 60 * 1000L);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = note("status", "Taking orders", null).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(ONGOING, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(ONGOING, n);
        if (thread == null) {
            running = true;
            thread = new Thread(this::watch, "orders");
            thread.start();
        }
        return START_NOT_STICKY;
    }

    private void watch() {
        long top = -1;
        while (running) {
            try {
                JSONArray making = fetch().getJSONArray("making");
                long max = Math.max(top, 0);
                for (int i = 0; i < making.length(); i++) {
                    JSONObject o = making.getJSONObject(i);
                    long id = o.getLong("id");
                    if (top >= 0 && id > top && !MainActivity.visible) {
                        String drink = o.getString("drink").replace('-', ' ');
                        drink = drink.substring(0, 1).toUpperCase() + drink.substring(1);
                        notes.notify((int) (1000 + id), note("orders", "#" + id + " " + o.getString("name"), o.optString("text", drink)).setAutoCancel(true).build());
                    }
                    max = Math.max(max, id);
                }
                top = max;
            } catch (Exception ignored) {
                // Offline: try again on the next pass.
            }
            try {
                Thread.sleep(5000);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    private JSONObject fetch() throws Exception {
        String url = MainActivity.prefs(this).getString("url", "");
        HttpURLConnection c = (HttpURLConnection) new URL(url + "/api/orders").openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        c.setUseCaches(false);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return new JSONObject(out.toString("UTF-8"));
        } finally {
            c.disconnect();
        }
    }

    private Notification.Builder note(String channel, String title, String text) {
        PendingIntent tap = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, channel)
                .setSmallIcon(R.drawable.ic_note)
                .setColor(getColor(R.color.ink))
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(tap);
    }

    @Override
    public void onTaskRemoved(Intent root) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (thread != null) thread.interrupt();
        if (lock.isHeld()) lock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
