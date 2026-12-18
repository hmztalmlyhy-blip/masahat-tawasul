package com.masahat.tawasul;

import android.media.MediaRecorder;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;

/**
 * Records a short voice message (AAC in MPEG-4, mono, 32 kbps => about 240 KB of base64 for 45 s)
 * so it can be stored inside a database row without needing paid file storage.
 * Events go to window.__masahatRec.dispatch({type: started | done | cancelled | error}).
 * After "done" the page calls take() once to get the base64 audio.
 */
final class VoiceRecorder {
    static final int MAX_MS = 45000;
    private static final int MIN_MS = 600;

    private final MainActivity activity;
    private MediaRecorder recorder;
    private File file;
    private long startedAt;
    private String lastBase64 = "";

    VoiceRecorder(MainActivity activity) {
        this.activity = activity;
    }

    /** Must be called on the UI thread. */
    void start() {
        if (recorder != null) return;
        activity.ensureAudioPermission(new MainActivity.PermissionCallback() {
            @Override
            public void onResult(boolean granted) {
                if (granted) begin();
                else emit("error", "permission", 0);
            }
        });
    }

    @SuppressWarnings("deprecation")
    private void begin() {
        if (recorder != null) return;
        try {
            file = File.createTempFile("voice", ".m4a", activity.getCacheDir());
            MediaRecorder r = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(activity) : new MediaRecorder();
            r.setAudioSource(MediaRecorder.AudioSource.MIC);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            r.setAudioChannels(1);
            r.setAudioSamplingRate(16000);
            r.setAudioEncodingBitRate(32000);
            r.setMaxDuration(MAX_MS);
            r.setOutputFile(file.getAbsolutePath());
            r.setOnInfoListener(new MediaRecorder.OnInfoListener() {
                @Override
                public void onInfo(MediaRecorder mr, int what, int extra) {
                    if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) finish(true);
                }
            });
            r.prepare();
            r.start();
            recorder = r;
            startedAt = SystemClock.elapsedRealtime();
            emit("started", null, 0);
        } catch (Throwable t) {
            release();
            emit("error", "failed", 0);
        }
    }

    /** keep=true sends the recording to the page, keep=false throws it away. */
    void stop(boolean keep) {
        finish(keep);
    }

    void cancel() {
        if (recorder != null) finish(false);
    }

    String take() {
        String v = lastBase64;
        lastBase64 = "";
        return v;
    }

    private void finish(boolean keep) {
        if (recorder == null) return;
        long ms = SystemClock.elapsedRealtime() - startedAt;
        boolean stopped = true;
        try {
            recorder.stop();
        } catch (RuntimeException e) {
            stopped = false; // stop() throws when nothing was recorded
        }
        File f = file;
        release();
        if (!keep) {
            if (f != null) f.delete();
            emit("cancelled", null, 0);
            return;
        }
        if (!stopped || ms < MIN_MS) {
            if (f != null) f.delete();
            emit("error", "too_short", 0);
            return;
        }
        try {
            lastBase64 = Base64.encodeToString(readFile(f), Base64.NO_WRAP);
            emit("done", null, ms);
        } catch (Throwable t) {
            emit("error", "failed", 0);
        } finally {
            if (f != null) f.delete();
        }
    }

    private void release() {
        if (recorder != null) {
            try { recorder.release(); } catch (Throwable ignored) { }
        }
        recorder = null;
        file = null;
    }

    private static byte[] readFile(File f) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = in.read(chunk)) > 0) out.write(chunk, 0, n);
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    private void emit(String type, String code, long ms) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", type);
            if (code != null) o.put("code", code);
            o.put("ms", ms);
        } catch (Exception ignored) { }
        activity.runJs("window.__masahatRec&&window.__masahatRec.dispatch(" + o.toString() + ");");
    }
}
