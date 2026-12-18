package com.masahat.tawasul;

import android.content.Context;
import android.content.SharedPreferences;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.util.Map;
import java.util.regex.Pattern;

/** Exposed to the page as window.AndroidAPI. */
public class NativeBridge {
    private static final Pattern SAFE_CALLBACK = Pattern.compile("^[A-Za-z_$][A-Za-z0-9_$.]*$");
    private static final Pattern HEX_COLOR = Pattern.compile("^#[0-9a-fA-F]{6}$");

    private final MainActivity activity;
    private final SpeechOutput output;
    private final SpeechInput input;
    private final SharedPreferences store;
    private final VoiceRecorder recorder;
    private final Translator translator;

    NativeBridge(MainActivity activity, SpeechOutput output, SpeechInput input) {
        this.activity = activity;
        this.output = output;
        this.input = input;
        this.store = activity.getSharedPreferences("masahat_store", Context.MODE_PRIVATE);
        this.recorder = new VoiceRecorder(activity);
        this.translator = new Translator(new Translator.Callback() {
            @Override public void onResult(int id, boolean ok, String text) {
                JSONObject o = new JSONObject();
                try {
                    o.put("id", id);
                    o.put("ok", ok);
                    o.put("text", text == null ? "" : text);
                } catch (Exception ignored) { }
                // U+2028/2029 are legal in JSON but not in older JavaScript string literals.
                String json = o.toString().replace(String.valueOf((char) 0x2028), "\\u2028")
                        .replace(String.valueOf((char) 0x2029), "\\u2029");
                activity.runJs("window.__masahatTr&&window.__masahatTr(" + json + ");");
            }
        });
    }

    /** Called when the activity stops: never keep recording in the background. */
    void onStop() {
        recorder.cancel();
    }

    // ---------- Text to speech (names match the page's built-in adapter) ----------

    /** @return true when the request was accepted. */
    @JavascriptInterface
    public boolean speakText(final String text, final String locale) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { output.speak(text, locale); }
        });
        return true;
    }

    @JavascriptInterface
    public void stopSpeaking() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { output.stop(); }
        });
    }

    // ---------- Permissions ----------

    @JavascriptInterface
    public void requestPermission(final String permission, final String callbackName) {
        if (!"android.permission.RECORD_AUDIO".equals(permission)) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                activity.ensureAudioPermission(new MainActivity.PermissionCallback() {
                    @Override public void onResult(boolean granted) {
                        if (callbackName != null && SAFE_CALLBACK.matcher(callbackName).matches()) {
                            activity.runJs("if(typeof window['" + callbackName + "']==='function'){window['"
                                    + callbackName + "'](" + granted + ");}");
                        }
                    }
                });
            }
        });
    }

    // ---------- Speech recognition ----------

    @JavascriptInterface
    public boolean isRecognitionAvailable() {
        return SpeechRecognizer.isRecognitionAvailable(activity);
    }

    @JavascriptInterface
    public void startRecognition(final int id, final String lang, final boolean preferOffline) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { input.start(id, lang, preferOffline); }
        });
    }

    @JavascriptInterface
    public void stopRecognition(final int id) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { input.stop(id); }
        });
    }

    @JavascriptInterface
    public void cancelRecognition(final int id) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { input.cancel(id); }
        });
    }

    // ---------- Persistent mirror of localStorage ----------

    @JavascriptInterface
    public String loadStorage() {
        JSONObject o = new JSONObject();
        try {
            for (Map.Entry<String, ?> e : store.getAll().entrySet()) {
                if (e.getValue() instanceof String) o.put(e.getKey(), e.getValue());
            }
        } catch (Exception ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public void saveItem(String key, String value) {
        if (key != null && value != null) store.edit().putString(key, value).apply();
    }

    @JavascriptInterface
    public void removeItem(String key) {
        if (key != null) store.edit().remove(key).apply();
    }

    @JavascriptInterface
    public void clearStorage() {
        store.edit().clear().apply();
    }

    // ---------- System bars follow the page theme ----------

    @JavascriptInterface
    public void setThemeColor(final String hex) {
        if (hex == null || !HEX_COLOR.matcher(hex).matches()) return;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { activity.applyBarColors(hex); }
        });
    }

    // ---------- Friends: voice messages ----------

    @JavascriptInterface
    public void recStart() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { recorder.start(); }
        });
    }

    @JavascriptInterface
    public void recStop() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { recorder.stop(true); }
        });
    }

    @JavascriptInterface
    public void recCancel() {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() { recorder.stop(false); }
        });
    }

    @JavascriptInterface
    public String recTake() {
        return recorder.take();
    }

    // ---------- Translation (the page cannot reach translation services itself) ----------

    /** Result arrives later as window.__masahatTr({id, ok, text}). */
    @JavascriptInterface
    public void translate(final int id, final String text, final String from, final String to) {
        translator.translate(id, text, from, to);
    }
}
