package com.masahat.tawasul;

import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import org.json.JSONObject;

import java.util.ArrayList;

/**
 * Android SpeechRecognizer wrapper that feeds the JavaScript SpeechRecognition
 * shim (assets/www/native-bridge.js). Always used from the main thread.
 */
class SpeechInput {
    private final MainActivity activity;
    private SpeechRecognizer recognizer;
    private int currentId = -1;
    private boolean offlineMode = false;

    SpeechInput(MainActivity activity) {
        this.activity = activity;
    }

    void start(final int id, final String lang, final boolean preferOffline) {
        destroyRecognizer(false);
        currentId = id;
        offlineMode = preferOffline;
        if (!SpeechRecognizer.isRecognitionAvailable(activity)) {
            emitError(id, "service-not-allowed-missing");
            return;
        }
        activity.ensureAudioPermission(new MainActivity.PermissionCallback() {
            @Override public void onResult(boolean granted) {
                if (currentId != id) return;           // cancelled while waiting
                if (!granted) { emitError(id, "not-allowed"); return; }
                begin(id, lang, preferOffline);
            }
        });
    }

    private void begin(final int id, String lang, boolean preferOffline) {
        try {
            recognizer = SpeechRecognizer.createSpeechRecognizer(activity);
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) { emit(id, "start", null, null, 0); }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rmsdB) { }
                @Override public void onBufferReceived(byte[] buffer) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onPartialResults(Bundle partialResults) { }
                @Override public void onEvent(int eventType, Bundle params) { }

                @Override public void onResults(Bundle results) {
                    if (currentId != id) return;
                    ArrayList<String> list = results == null ? null
                            : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    float[] conf = results == null ? null
                            : results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
                    if (list != null && !list.isEmpty() && list.get(0) != null && !list.get(0).trim().isEmpty()) {
                        emit(id, "result", list.get(0), null, (conf != null && conf.length > 0) ? conf[0] : 0.9f);
                    } else {
                        emit(id, "error", null, "no-speech", 0);
                    }
                    finish(id);
                }

                @Override public void onError(int error) {
                    if (currentId != id) return;
                    String code = mapError(error);
                    if (code == null) { finish(id); return; }
                    emitError(id, code);
                }
            });

            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang == null ? "ar-SA" : lang);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, activity.getPackageName());
            if (preferOffline) intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            recognizer.startListening(intent);
        } catch (Exception e) {
            emitError(id, "audio-capture");
        }
    }

    private String mapError(int error) {
        switch (error) {
            case 1: case 2: case 4: case 10: case 11: return "network";  // network, timeout, server, busy, disconnected
            case 3: return "audio-capture";
            case 5: return null;                                        // client error (our own cancel)
            case 6: case 7: return "no-speech";
            case 8: return "network";                                   // recognizer busy
            case 9: return "not-allowed";
            case 12: case 13: return "language-not-supported";
            default: return "network";
        }
    }

    void stop(int id) {
        if (id != currentId || recognizer == null) return;
        try { recognizer.stopListening(); } catch (Exception e) { emitError(id, "audio-capture"); }
    }

    /** Cancels a specific session (JS abort()). */
    void cancel(int id) {
        if (id != currentId) return;
        destroyRecognizer(false);
        currentId = -1;
    }

    /** Cancels whatever is running (app going to background / page reload). */
    void cancel(boolean notifyPage) {
        if (currentId < 0) return;
        int id = currentId;
        destroyRecognizer(false);
        currentId = -1;
        if (notifyPage) emit(id, "end", null, null, 0);
    }

    void destroy() {
        destroyRecognizer(false);
        currentId = -1;
    }

    private void finish(int id) {
        if (currentId != id) return;
        destroyRecognizer(false);
        currentId = -1;
        emit(id, "end", null, null, 0);
    }

    private void emitError(int id, String code) {
        // Offline model missing: show the page's own "offline speech not supported" message.
        if (offlineMode && ("network".equals(code) || "language-not-supported".equals(code))) {
            activity.runJs("if(window.notify)notify('offlineRecognitionUnsupported')");
        } else {
            emit(id, "error", null, code, 0);
        }
        finish(id);
    }

    private void destroyRecognizer(boolean unused) {
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (Exception ignored) { }
            try { recognizer.destroy(); } catch (Exception ignored) { }
            recognizer = null;
        }
    }

    private void emit(int id, String type, String text, String error, float confidence) {
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("type", type);
            if (text != null) { o.put("text", text); o.put("confidence", confidence); }
            if (error != null) o.put("error", error);
            activity.runJs("window.__masahatSTT&&window.__masahatSTT.dispatch(" + o.toString() + ")");
        } catch (Exception ignored) { }
    }
}
