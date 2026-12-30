package com.bhavz95.coffeepos;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import org.json.JSONArray;
import org.json.JSONObject;

/** Plays one sound on a Google speaker over Wi-Fi. This phone hosts the sound while it plays. */
final class Cast implements AutoCloseable {
    private static final String NS = "urn:x-cast:com.google.cast.";
    private static final String PLAYER = "CC1AD845"; // Google's default media player
    private static final int LAUNCH = 2, LOAD = 3;

    private final Socket socket;
    private final DataInputStream in;
    private final OutputStream out;
    private final long deadline;

    private Cast(String host, int port, int seconds) throws Exception {
        // Speakers use self-signed certificates, so there is no authority to check against.
        TrustManager any = new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] c, String a) {}
            @Override public void checkServerTrusted(X509Certificate[] c, String a) {}
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        };
        SSLContext tls = SSLContext.getInstance("TLS");
        tls.init(null, new TrustManager[] {any}, new SecureRandom());
        deadline = System.currentTimeMillis() + seconds * 1000L;
        Socket plain = new Socket();
        try {
            plain.connect(new InetSocketAddress(host, port), 4000);
            plain.setSoTimeout(10000);
            socket = tls.getSocketFactory().createSocket(plain, host, port, true);
            in = new DataInputStream(socket.getInputStream());
            out = socket.getOutputStream();
        } catch (IOException e) {
            plain.close();
            throw e;
        }
    }

    /** Returns once the sound has finished. */
    static void play(String host, int port, byte[] wav) throws Exception {
        try (Cast c = new Cast(host, port, 30); ServerSocket files = new ServerSocket(0)) {
            Thread server = new Thread(() -> serve(files, wav), "sound");
            server.setDaemon(true);
            server.start();
            InetAddress me = c.socket.getLocalAddress();
            String ip = me.getHostAddress().replaceFirst("%.*", "");
            if (me instanceof Inet6Address) ip = "[" + ip + "]";
            c.run("http://" + ip + ":" + files.getLocalPort() + "/" + System.currentTimeMillis() + ".wav");
        }
    }

    private void run(String url) throws Exception {
        String player = null;
        boolean launched = false;
        int session = -1;
        send("receiver-0", "tp.connection", new JSONObject().put("type", "CONNECT"));
        send("receiver-0", "receiver", new JSONObject().put("type", "GET_STATUS").put("requestId", 1));
        while (System.currentTimeMillis() < deadline) {
            String[] m = read(); // from, namespace, text
            JSONObject msg = new JSONObject(m[2]);
            String type = msg.optString("type");
            switch (type) {
                case "PING":
                    send(m[0], "tp.heartbeat", new JSONObject().put("type", "PONG"));
                    break;
                case "RECEIVER_STATUS":
                    if (player != null) break;
                    player = findPlayer(msg);
                    if (player != null) {
                        send(player, "tp.connection", new JSONObject().put("type", "CONNECT"));
                        send(player, "media", new JSONObject().put("type", "LOAD").put("requestId", LOAD).put("autoplay", true)
                                .put("media", new JSONObject().put("contentId", url).put("contentType", "audio/wav").put("streamType", "BUFFERED")));
                    } else if (!launched) {
                        launched = true;
                        send("receiver-0", "receiver", new JSONObject().put("type", "LAUNCH").put("requestId", LAUNCH).put("appId", PLAYER));
                    }
                    break;
                case "MEDIA_STATUS":
                    JSONArray all = msg.optJSONArray("status");
                    for (int i = 0; all != null && i < all.length(); i++) {
                        JSONObject s = all.optJSONObject(i);
                        int id = s.optInt("mediaSessionId", -1);
                        if (msg.optInt("requestId") == LOAD) session = id;
                        if (session < 0 || id != session || !"IDLE".equals(s.optString("playerState"))) continue;
                        if ("ERROR".equals(s.optString("idleReason"))) throw new IOException("Playback failed");
                        if (!s.optString("idleReason").isEmpty()) return;
                    }
                    break;
                case "CLOSE":
                    if (m[0].equals(player)) throw new IOException("Speaker closed the player");
                    break;
                case "LAUNCH_ERROR":
                case "LOAD_FAILED":
                case "LOAD_CANCELLED":
                case "INVALID_REQUEST":
                    throw new IOException(type);
                default:
            }
        }
        throw new IOException("Timed out");
    }

    private static String findPlayer(JSONObject msg) {
        JSONObject status = msg.optJSONObject("status");
        JSONArray apps = status == null ? null : status.optJSONArray("applications");
        for (int i = 0; apps != null && i < apps.length(); i++) {
            JSONObject app = apps.optJSONObject(i);
            if (PLAYER.equals(app.optString("appId")) && !app.optString("transportId").isEmpty()) return app.optString("transportId");
        }
        return null;
    }

    // A cast message is a 4-byte length, then a small protobuf: 2 from, 3 to, 4 namespace, 6 text.
    private void send(String to, String ns, JSONObject body) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        b.write(new byte[] {8, 0});
        field(b, 2, "coffee-pos");
        field(b, 3, to);
        field(b, 4, NS + ns);
        b.write(new byte[] {40, 0});
        field(b, 6, body.toString());
        int n = b.size();
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(new byte[] {(byte) (n >> 24), (byte) (n >> 16), (byte) (n >> 8), (byte) n});
        b.writeTo(frame);
        out.write(frame.toByteArray());
        out.flush();
    }

    private static void field(ByteArrayOutputStream b, int number, String text) throws IOException {
        byte[] t = text.getBytes(StandardCharsets.UTF_8);
        b.write(number << 3 | 2);
        int n = t.length;
        for (; n > 127; n >>>= 7) b.write(n & 127 | 128);
        b.write(n);
        b.write(t);
    }

    private String[] read() throws IOException {
        int size = in.readInt();
        if (size < 0 || size > 1 << 20) throw new IOException("Bad message");
        byte[] d = new byte[size];
        in.readFully(d);
        String[] m = {"", "", "{}"};
        int[] at = {0};
        while (at[0] < size) {
            int tag = varint(d, at), n = varint(d, at);
            if ((tag & 7) == 0) continue;
            if ((tag & 7) != 2 || n < 0 || n > size - at[0]) throw new IOException("Bad message");
            int slot = tag >> 3 == 2 ? 0 : tag >> 3 == 4 ? 1 : tag >> 3 == 6 ? 2 : -1;
            if (slot >= 0) m[slot] = new String(d, at[0], n, StandardCharsets.UTF_8);
            at[0] += n;
        }
        return m;
    }

    private static int varint(byte[] d, int[] at) throws IOException {
        int v = 0;
        for (int shift = 0; shift < 64; shift += 7) {
            if (at[0] >= d.length) throw new IOException("Bad message");
            byte x = d[at[0]++];
            if (shift < 32) v |= (x & 127) << shift;
            if (x >= 0) return v;
        }
        throw new IOException("Bad message");
    }

    /** Adds a moment of silence first: speakers swallow the start of a sound as they wake. */
    static byte[] padded(byte[] wav, int ms) {
        int at = 12;
        while (at + 8 <= wav.length && !(wav[at] == 'd' && wav[at + 1] == 'a' && wav[at + 2] == 't' && wav[at + 3] == 'a')) {
            int skip = get(wav, at + 4);
            if (skip < 0) return wav;
            at += 8 + skip + (skip & 1);
            if (at < 0) return wav;
        }
        if (at + 8 > wav.length || at < 36) return wav;
        int align = Math.max(1, wav[32] & 255);
        int quiet = (int) ((long) get(wav, 28) * ms / 1000) / align * align;
        int body = at + 8, sound = wav.length - body;
        byte[] r = new byte[wav.length + quiet];
        System.arraycopy(wav, 0, r, 0, body);
        System.arraycopy(wav, body, r, body + quiet, sound);
        put(r, 4, r.length - 8);
        put(r, at + 4, sound + quiet);
        return r;
    }

    private static int get(byte[] b, int i) {
        return b[i] & 255 | (b[i + 1] & 255) << 8 | (b[i + 2] & 255) << 16 | b[i + 3] << 24;
    }

    private static void put(byte[] b, int i, int v) {
        for (int k = 0; k < 4; k++) b[i + k] = (byte) (v >> 8 * k);
    }

    private static void serve(ServerSocket files, byte[] wav) {
        while (true) {
            Socket s;
            try {
                s = files.accept();
            } catch (IOException closed) {
                return;
            }
            Thread t = new Thread(() -> answer(s, wav), "sound-reply");
            t.setDaemon(true);
            t.start();
        }
    }

    private static void answer(Socket socket, byte[] wav) {
        try (Socket s = socket) {
            s.setSoTimeout(5000);
            BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII));
            String first = r.readLine();
            if (first == null) return;
            int from = 0, to = wav.length - 1;
            boolean part = false;
            for (String h; (h = r.readLine()) != null && !h.isEmpty(); ) {
                String low = h.toLowerCase(java.util.Locale.ROOT).replace(" ", "");
                if (!low.matches("range:bytes=\\d+-\\d*")) continue;
                String[] range = low.substring(12).split("-");
                from = Integer.parseInt(range[0]);
                if (range.length > 1) to = Math.min(to, Integer.parseInt(range[1]));
                part = true;
            }
            boolean ok = from <= to;
            byte[] body = ok ? Arrays.copyOfRange(wav, from, to + 1) : new byte[0];
            String head = "HTTP/1.1 " + (!ok ? "416 Range Not Satisfiable" : part ? "206 Partial Content" : "200 OK")
                    + "\r\nContent-Type: audio/wav\r\nAccept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nConnection: close"
                    + "\r\nContent-Length: " + body.length
                    + (!ok ? "\r\nContent-Range: bytes */" + wav.length
                            : part ? "\r\nContent-Range: bytes " + from + "-" + to + "/" + wav.length : "")
                    + "\r\n\r\n";
            OutputStream o = s.getOutputStream();
            o.write(head.getBytes(StandardCharsets.US_ASCII));
            if (!first.startsWith("HEAD")) o.write(body);
            o.flush();
        } catch (IOException | NumberFormatException ignored) {
            // The speaker will ask again.
        }
    }

    @Override
    public void close() throws IOException {
        socket.close();
    }
}
