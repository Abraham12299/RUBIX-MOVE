package studio.rubix.move;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

/** Shows the game, which is stored inside the app, and lends it the camera when the player allows it. */
public class MainActivity extends Activity {
    // A private https address served from the app's own files. Browsers only give the camera to https pages.
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private PermissionRequest waiting;
    private TextToSpeech voice;
    private boolean voiceReady, loaded;
    private String ghost;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try { // draw beside the camera hole on newer phones
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1);
            getWindow().setAttributes(p);
        } catch (Exception older) { /* Android 8 and older have no camera hole */ }
        web = new WebView(this);
        web.setBackgroundColor(0xffffd21f);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "RubixApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return !HOST.equals(Uri.parse(url).getHost()); }
            @Override public void onPageFinished(WebView v, String url) { loaded = true; race(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(new Runnable() { @Override public void run() { askCamera(r); } });
            }
        });
        voice = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override public void onInit(int status) {
                voiceReady = status == TextToSpeech.SUCCESS;
                if (voiceReady) voice.setLanguage(Locale.UK);
            }
        });
        take(getIntent());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private void askCamera(PermissionRequest r) {
        boolean camera = false;
        for (String what : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(what)) camera = true;
        if (!camera || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            r.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        } else {
            waiting = r;
            requestPermissions(new String[] { Manifest.permission.CAMERA }, 1);
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (waiting == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) waiting.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        else waiting.deny();
        waiting = null;
    }

    private WebResourceResponse serve(Uri u) {
        String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
        if (path.isEmpty()) path = "index.html";
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-cache");
        try {
            if (!HOST.equals(u.getHost()) || path.contains("..")) throw new IOException(path);
            WebResourceResponse r = new WebResourceResponse(type(path), path.matches(".*\\.(html|js|md)$") ? "utf-8" : null, getAssets().open("www/" + path));
            r.setResponseHeaders(h);
            return r;
        } catch (IOException missing) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", h, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String type(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        if (e.equals("html")) return "text/html";
        if (e.equals("js")) return "text/javascript";
        if (e.equals("wasm")) return "application/wasm";
        if (e.equals("jpg")) return "image/jpeg";
        if (e.equals("png")) return "image/png";
        if (e.equals("woff2")) return "font/woff2";
        if (e.equals("glb")) return "model/gltf-binary";
        return "application/octet-stream";
    }

    /** A friend's ghost, shared into the app from WhatsApp or anywhere else. */
    private void take(Intent i) {
        if (i != null && Intent.ACTION_SEND.equals(i.getAction())) { ghost = i.getStringExtra(Intent.EXTRA_TEXT); race(); }
    }
    private void race() {
        if (!loaded || ghost == null) return;
        String js = "(function(t,n){if(window.rubixGhost)rubixGhost(t);else if(n)setTimeout(arguments.callee,200,t,n-1)})(" + JSONObject.quote(ghost) + ",50)";
        ghost = null;
        web.evaluateJavascript(js, null);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); }

    @Override public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.rubixBack?String(rubixBack()):'false'", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (v == null || !v.contains("true")) moveTaskToBack(true); }
        });
    }
    @Override protected void onPause() { super.onPause(); if (voice != null) voice.stop(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { if (voice != null) voice.shutdown(); web.destroy(); super.onDestroy(); }

    private class Bridge {
        @JavascriptInterface public void say(String t) { if (voiceReady) voice.speak(t, TextToSpeech.QUEUE_FLUSH, null, "coach"); }
        @JavascriptInterface public void hush() { if (voiceReady) voice.stop(); }
        @JavascriptInterface public void share(final String t) {
            runOnUiThread(new Runnable() { @Override public void run() {
                startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Send my ghost"));
            } });
        }
    }
}
