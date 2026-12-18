package com.masahat.tawasul;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Hosts the original HTML app inside a WebView and connects it to native
 * Android speech recognition, text-to-speech and the microphone permission.
 */
public class MainActivity extends Activity {

    interface PermissionCallback { void onResult(boolean granted); }

    static final String HOST = "appassets.androidplatform.net";
    static final String START_URL = "https://" + HOST + "/index.html";
    static final String FALLBACK_URL = "file:///android_asset/www/index.html";
    private static final int REQ_AUDIO = 4201;
    private static final String PREFS = "masahat_native";

    private WebView webView;
    private SpeechOutput speechOutput;
    private SpeechInput speechInput;
    private NativeBridge bridge;
    private boolean usingFallback = false;
    private FrameLayout root;
    private View statusBg;
    private View navBg;
    private OnBackInvokedCallback backCallback;
    private final List<PermissionCallback> pendingAudio = new ArrayList<PermissionCallback>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1b1e1d"));
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#1b1e1d"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        statusBg = new View(this);
        root.addView(statusBg, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.TOP));
        navBg = new View(this);
        navBg.setBackgroundColor(Color.parseColor("#1b1e1d"));
        root.addView(navBg, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM));
        // Edge-to-edge (enforced on Android 15+): keep the page clear of the system bars and the keyboard.
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                int l, t, r, b;
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    l = i.left; t = i.top; r = i.right; b = i.bottom;
                } else {
                    l = in.getSystemWindowInsetLeft(); t = in.getSystemWindowInsetTop();
                    r = in.getSystemWindowInsetRight(); b = in.getSystemWindowInsetBottom();
                }
                FrameLayout.LayoutParams wp = (FrameLayout.LayoutParams) webView.getLayoutParams();
                wp.setMargins(l, t, r, b);
                webView.setLayoutParams(wp);
                statusBg.getLayoutParams().height = t;
                statusBg.requestLayout();
                navBg.getLayoutParams().height = b;
                navBg.requestLayout();
                return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
            }
        });
        setContentView(root);
        applyBarColors("#1b1e1d");

        speechOutput = new SpeechOutput(this);
        speechInput = new SpeechInput(this);
        configureWebView();
        bridge = new NativeBridge(this, speechOutput, speechInput);
        webView.addJavascriptInterface(bridge, "AndroidAPI");

        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = new OnBackInvokedCallback() {
                @Override public void onBackInvoked() { handleBack(); }
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);                 // keep the exact design regardless of system font scale
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setAllowFileAccess(false);        // enabled only if the https asset origin fails
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WebView.setWebContentsDebuggingEnabled(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                if ("https".equals(scheme) && HOST.equals(u.getHost())) {
                    return serveAsset(u.getPath());
                }
                if (usingFallback && "file".equals(scheme)
                        && u.getPath() != null && u.getPath().startsWith("/android_asset/www/")) {
                    return null;
                }
                if ("data".equals(scheme) || "blob".equals(scheme) || "about".equals(scheme)) {
                    return null;
                }
                // Friends chat goes through ntfy.sh.
                if ("https".equals(scheme) && "ntfy.sh".equals(u.getHost())) {
                    return null;
                }
                // Everything else is local: block it.
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                        new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
                if (usingFallback && "file".equals(u.getScheme())) return false;
                return true; // never navigate away from the app
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && !usingFallback
                        && START_URL.equals(request.getUrl().toString())) {
                    usingFallback = true;
                    view.getSettings().setAllowFileAccess(true);
                    view.loadUrl(FALLBACK_URL);
                }
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                speechInput.cancel(true);
                speechOutput.stop();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        boolean wantsAudio = false;
                        for (String r : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) wantsAudio = true;
                        }
                        Uri origin = request.getOrigin();
                        boolean ours = origin != null && (HOST.equals(origin.getHost())
                                || "file".equals(origin.getScheme()));
                        if (!wantsAudio || !ours) { request.deny(); return; }
                        ensureAudioPermission(new PermissionCallback() {
                            @Override public void onResult(boolean granted) {
                                if (granted) {
                                    request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                                } else {
                                    request.deny();
                                }
                            }
                        });
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             WebChromeClient.FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                } catch (Throwable t) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
    }

    private ValueCallback<Uri[]> fileCallback;
    private static final int REQ_FILE = 4711;

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
                fileCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private WebResourceResponse serveAsset(String path) {
        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
        String rel = path.startsWith("/") ? path.substring(1) : path;
        if (rel.contains("..")) return notFound();
        try {
            InputStream in = getAssets().open("www/" + rel);
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mimeFor(rel), "UTF-8", 200, "OK", headers, in);
        } catch (IOException e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".js")) return "text/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".woff")) return "font/woff";
        if (n.endsWith(".ttf")) return "font/ttf";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".ogg")) return "audio/ogg";
        if (n.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    // ---- Microphone permission (single in-flight request, many waiting callers) ----

    void ensureAudioPermission(PermissionCallback cb) {
        if (Build.VERSION.SDK_INT < 23
                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            cb.onResult(true);
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean askedBefore = prefs.getBoolean("audioAsked", false);
        if (askedBefore && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)
                && pendingAudio.isEmpty()) {
            // Permanently denied: the system dialog will not appear again, so send the user to settings.
            Toast.makeText(this, "فعّل إذن الميكروفون من إعدادات التطبيق\nEnable the microphone permission in app settings",
                    Toast.LENGTH_LONG).show();
            try {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", getPackageName(), null));
                startActivity(i);
            } catch (Exception ignored) { }
            cb.onResult(false);
            return;
        }
        boolean first = pendingAudio.isEmpty();
        pendingAudio.add(cb);
        if (first) {
            prefs.edit().putBoolean("audioAsked", true).apply();
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_AUDIO);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_AUDIO) return;
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        List<PermissionCallback> copy = new ArrayList<PermissionCallback>(pendingAudio);
        pendingAudio.clear();
        for (PermissionCallback cb : copy) cb.onResult(granted);
    }

    // ---- Helpers used by the bridge ----

    void runJs(final String js) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (webView != null) webView.evaluateJavascript(js, (ValueCallback<String>) null);
            }
        });
    }

    void applyBarColors(String hex) {
        int color;
        try { color = Color.parseColor(hex); } catch (Exception e) { return; }
        // Light page => dark system-bar icons; dark page => light icons.
        boolean lightPage = (0.299 * Color.red(color) + 0.587 * Color.green(color)
                + 0.114 * Color.blue(color)) > 150;
        Window w = getWindow();
        if (root != null) root.setBackgroundColor(color);
        if (webView != null) webView.setBackgroundColor(color);
        if (statusBg != null) statusBg.setBackgroundColor(color);
        if (navBg != null) navBg.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT >= 30) {
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
            android.view.WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                int m = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(lightPage ? m : 0, m);
            }
        } else {
            w.setStatusBarColor(color);
            w.setNavigationBarColor(color);
            if (Build.VERSION.SDK_INT >= 23) {
                int flags = 0;
                if (lightPage) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                w.getDecorView().setSystemUiVisibility(flags);
            }
        }
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
    }

    // ---- Lifecycle ----

    @Override
    protected void onStart() {
        super.onStart();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onStop() {
        speechInput.cancel(true);
        speechOutput.stop();
        if (bridge != null) bridge.onStop();
        if (webView != null) webView.onPause();
        super.onStop();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();   // Android 12 and below
    }

    /** Close an open dialog first, then return to the chat screen, then exit. */
    private void handleBack() {
        if (webView == null) { finish(); return; }
        String js = "(function(){var d=document.querySelector('dialog[open]');"
                + "if(d){d.close();return 'x';}"
                + "if(window.Social&&window.Social.back()){return 'x';}"
                + "if(typeof activeScreen!=='undefined'&&activeScreen!=='chat'){showScreen('chat');return 'x';}"
                + "return 'exit';})()";
        webView.evaluateJavascript(js, new ValueCallback<String>() {
            @Override public void onReceiveValue(String value) {
                if (value != null && value.contains("exit")) finish();
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        }
        speechInput.destroy();
        speechOutput.shutdown();
        if (webView != null) {
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) parent.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
