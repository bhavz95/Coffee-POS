package com.bhavz95.coffeepos;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Map;
import java.util.function.Consumer;

/** Finds Google speakers, and speaker groups, on this Wi-Fi. Use from the main thread. */
final class Speakers implements NsdManager.DiscoveryListener {
    static final class Found {
        String id, name, host;
        int port;
    }

    private final NsdManager nsd;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<NsdServiceInfo> waiting = new ArrayDeque<>();
    private final Consumer<Found> onFound;
    private boolean resolving, stopped;

    Speakers(Context c, Consumer<Found> onFound) {
        this.onFound = onFound;
        nsd = c.getSystemService(NsdManager.class);
        nsd.discoverServices("_googlecast._tcp", NsdManager.PROTOCOL_DNS_SD, this);
    }

    void stop() {
        if (stopped) return;
        stopped = true;
        try {
            nsd.stopServiceDiscovery(this);
        } catch (IllegalArgumentException ignored) {
            // It never started.
        }
    }

    // Android looks up one address at a time.
    private void next() {
        if (stopped || resolving || waiting.isEmpty()) return;
        resolving = true;
        nsd.resolveService(waiting.poll(), new NsdManager.ResolveListener() {
            @Override
            public void onServiceResolved(NsdServiceInfo s) {
                Found f = read(s);
                main.post(() -> {
                    if (f != null && !stopped) onFound.accept(f);
                    resolving = false;
                    next();
                });
            }

            @Override
            public void onResolveFailed(NsdServiceInfo s, int error) {
                main.postDelayed(() -> {
                    if (error == NsdManager.FAILURE_ALREADY_ACTIVE) waiting.add(s);
                    resolving = false;
                    next();
                }, 300);
            }
        });
    }

    private static Found read(NsdServiceInfo s) {
        InetAddress host = s.getHost();
        if (Build.VERSION.SDK_INT >= 34) {
            for (InetAddress a : s.getHostAddresses()) if (a instanceof Inet4Address) host = a;
        }
        if (host == null) return null;
        Found f = new Found();
        f.host = host.getHostAddress();
        f.port = s.getPort();
        f.name = text(s, "fn", s.getServiceName());
        f.id = text(s, "id", s.getServiceName());
        return f;
    }

    private static String text(NsdServiceInfo s, String key, String fallback) {
        Map<String, byte[]> all = s.getAttributes();
        byte[] v = all == null ? null : all.get(key);
        return v == null || v.length == 0 ? fallback : new String(v, StandardCharsets.UTF_8);
    }

    @Override
    public void onServiceFound(NsdServiceInfo s) {
        main.post(() -> {
            waiting.add(s);
            next();
        });
    }

    @Override public void onServiceLost(NsdServiceInfo s) {}
    @Override public void onDiscoveryStarted(String type) {}
    @Override public void onDiscoveryStopped(String type) {}
    @Override public void onStartDiscoveryFailed(String type, int error) {}
    @Override public void onStopDiscoveryFailed(String type, int error) {}
}
