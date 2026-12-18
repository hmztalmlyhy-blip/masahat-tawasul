package com.masahat.tawasul;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.regex.Pattern;

/**
 * Translates short texts over HTTPS.
 *
 * The WebView stays locked to ntfy.sh (see MainActivity.shouldInterceptRequest); only this class
 * talks to the translation services, so the page can never reach any other host by itself.
 * Order: Google's public web endpoint first, then MyMemory when that fails.
 * Only the text and the two language codes are sent: no account, device id or friend code.
 */
class Translator {
    interface Callback {
        void onResult(int id, boolean ok, String text);
    }

    private static final Pattern LANG = Pattern.compile("^[a-z]{2,3}(-[A-Za-z]{2,4})?$");
    private static final int MAX_CHARS = 1500;          // the app limits messages to 1000
    private static final int MAX_RESPONSE_BYTES = 256 * 1024;
    private static final int MYMEMORY_CHUNK = 450;      // MyMemory accepts about 500 characters per request
    private static final String USER_AGENT = "Mozilla/5.0 (Linux; Android 10) MasahatTawasul";

    private final Callback callback;
    private final ExecutorService pool = Executors.newFixedThreadPool(2, new ThreadFactory() {
        @Override public Thread newThread(Runnable r) {
            Thread t = new Thread(r, "translator");
            t.setDaemon(true);
            return t;
        }
    });

    Translator(Callback callback) {
        this.callback = callback;
    }

    void translate(final int id, String text, final String from, final String to) {
        if (text == null || from == null || to == null
                || !LANG.matcher(from).matches() || !LANG.matcher(to).matches()
                || text.trim().isEmpty() || from.equals(to)) {
            callback.onResult(id, false, "");
            return;
        }
        final String clean = text.length() > MAX_CHARS ? text.substring(0, MAX_CHARS) : text;
        pool.execute(new Runnable() {
            @Override public void run() {
                String out = null;
                try { out = google(clean, from, to); } catch (Exception ignored) { /* try the next service */ }
                if (out == null || out.trim().isEmpty()) {
                    try { out = myMemory(clean, from, to); } catch (Exception ignored) { out = null; }
                }
                boolean ok = out != null && !out.trim().isEmpty();
                callback.onResult(id, ok, ok ? out.trim() : "");
            }
        });
    }

    // ---------- Google (public web endpoint, no key) ----------

    private static String google(String text, String from, String to) throws Exception {
        String url = "https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl="
                + URLEncoder.encode(from, "UTF-8") + "&tl=" + URLEncoder.encode(to, "UTF-8");
        byte[] body = ("q=" + URLEncoder.encode(text, "UTF-8")).getBytes("UTF-8");
        HttpURLConnection c = open(url, "POST");
        try {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8");
            OutputStream os = c.getOutputStream();
            try { os.write(body); } finally { os.close(); }
            JSONArray root = new JSONArray(read(c));
            JSONArray parts = root.optJSONArray(0);
            if (parts == null) return null;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < parts.length(); i++) {
                JSONArray seg = parts.optJSONArray(i);
                if (seg != null && !seg.isNull(0)) sb.append(seg.optString(0, ""));
            }
            return sb.toString();
        } finally {
            c.disconnect();
        }
    }

    // ---------- MyMemory (free, no key, small daily quota) ----------

    private static String myMemory(String text, String from, String to) throws Exception {
        StringBuilder out = new StringBuilder();
        for (String chunk : split(text, MYMEMORY_CHUNK)) {
            String url = "https://api.mymemory.translated.net/get?q=" + URLEncoder.encode(chunk, "UTF-8")
                    + "&langpair=" + URLEncoder.encode(from + "|" + to, "UTF-8");
            HttpURLConnection c = open(url, "GET");
            try {
                JSONObject o = new JSONObject(read(c));
                if (o.optInt("responseStatus", 0) != 200) return null;   // quota or error text is not a translation
                JSONObject data = o.optJSONObject("responseData");
                String t = data == null ? "" : data.optString("translatedText", "");
                if (t.isEmpty()) return null;
                if (out.length() > 0) out.append(' ');
                out.append(t);
            } finally {
                c.disconnect();
            }
        }
        return out.toString();
    }

    /** Splits at whitespace so no word is cut. */
    private static java.util.List<String> split(String text, int max) {
        java.util.ArrayList<String> parts = new java.util.ArrayList<String>();
        String rest = text.trim();
        while (rest.length() > max) {
            int cut = -1;
            for (int i = max; i > max / 2; i--) {
                if (Character.isWhitespace(rest.charAt(i))) { cut = i; break; }
            }
            if (cut < 0) cut = max;
            parts.add(rest.substring(0, cut).trim());
            rest = rest.substring(cut).trim();
        }
        if (!rest.isEmpty()) parts.add(rest);
        return parts;
    }

    // ---------- HTTP helpers ----------

    private static HttpURLConnection open(String url, String method) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(6000);
        c.setReadTimeout(8000);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("User-Agent", USER_AGENT);
        c.setRequestProperty("Accept", "application/json");
        return c;
    }

    private static String read(HttpURLConnection c) throws IOException {
        if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
        InputStream in = c.getInputStream();
        try {
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int n;
            while ((n = in.read(chunk)) > 0) {
                buf.write(chunk, 0, n);
                if (buf.size() > MAX_RESPONSE_BYTES) throw new IOException("too large");
            }
            return buf.toString("UTF-8");
        } finally {
            in.close();
        }
    }
}
