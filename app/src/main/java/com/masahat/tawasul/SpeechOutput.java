package com.masahat.tawasul;

import android.content.Intent;
import android.media.AudioAttributes;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Android TextToSpeech wrapper. Always used from the main thread. */
class SpeechOutput implements TextToSpeech.OnInitListener {
    private final MainActivity activity;
    private TextToSpeech tts;
    private boolean ready = false;
    private boolean failed = false;
    private String pendingText;
    private String pendingLocale;
    private final Set<String> installOffered = new HashSet<String>();

    SpeechOutput(MainActivity activity) {
        this.activity = activity;
        try {
            tts = new TextToSpeech(activity, this);
        } catch (Exception e) {
            failed = true;
        }
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS || tts == null) {
            failed = true;
            if (pendingText != null) { pendingText = null; activity.runJs("if(window.notify)notify('voiceFailed')"); }
            return;
        }
        ready = true;
        try {
            tts.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        } catch (Exception ignored) { }
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String utteranceId) { }
            @Override public void onDone(String utteranceId) { }
            @Override public void onError(String utteranceId) {
                activity.runJs("if(window.notify)notify('voiceFailed')");
            }
        });
        if (pendingText != null) {
            String t = pendingText, l = pendingLocale;
            pendingText = null;
            speak(t, l);
        }
    }

    void speak(String text, String localeTag) {
        if (text == null || text.trim().isEmpty()) return;
        if (failed || tts == null) {
            activity.runJs("if(window.notify)notify('voiceFailed')");
            return;
        }
        if (!ready) { pendingText = text; pendingLocale = localeTag; return; }

        Locale locale = Locale.forLanguageTag(localeTag == null ? "ar-SA" : localeTag.replace('_', '-'));
        int r = tts.setLanguage(locale);
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            r = tts.setLanguage(new Locale(locale.getLanguage()));
        }
        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
            activity.runJs("if(window.notify)notify('voiceFailed')");
            offerVoiceInstall(locale.getLanguage());
            return;
        }
        tts.setSpeechRate(1.0f);
        tts.setPitch(1.0f);

        List<String> chunks = split(text.trim(), Math.max(500, Math.min(3500, TextToSpeech.getMaxSpeechInputLength() - 100)));
        int mode = TextToSpeech.QUEUE_FLUSH;
        for (int i = 0; i < chunks.size(); i++) {
            int res = tts.speak(chunks.get(i), mode, null, "masahat-" + System.nanoTime() + "-" + i);
            if (res == TextToSpeech.ERROR) {
                activity.runJs("if(window.notify)notify('voiceFailed')");
                return;
            }
            mode = TextToSpeech.QUEUE_ADD;
        }
    }

    private void offerVoiceInstall(String language) {
        if (!installOffered.add(language)) return;   // offer once per language per launch
        try {
            Intent i = new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(i);
        } catch (Exception ignored) { }
    }

    private static List<String> split(String text, int max) {
        List<String> out = new ArrayList<String>();
        String rest = text;
        while (rest.length() > max) {
            int cut = -1;
            for (int i = max; i > max / 2; i--) {
                char c = rest.charAt(i);
                if (c == '.' || c == '!' || c == '?' || c == '\n' || c == '\u061F' || c == '\u060C' || c == ' ') { cut = i + 1; break; }
            }
            if (cut < 0) cut = max;
            out.add(rest.substring(0, cut));
            rest = rest.substring(cut);
        }
        if (!rest.isEmpty()) out.add(rest);
        return out;
    }

    void stop() {
        pendingText = null;
        try { if (tts != null) tts.stop(); } catch (Exception ignored) { }
    }

    void shutdown() {
        try {
            if (tts != null) { tts.stop(); tts.shutdown(); }
        } catch (Exception ignored) { }
        tts = null;
    }
}
