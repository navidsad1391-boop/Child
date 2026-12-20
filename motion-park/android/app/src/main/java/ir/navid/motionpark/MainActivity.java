package ir.navid.motionpark;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.content.pm.ApplicationInfo;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    private WebView web;
    private PermissionRequest pending;
    private static final String HOME = "https://appassets.androidplatform.net/assets/www/index.html";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this); setContentView(web);
        web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false); web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse response = loader.shouldInterceptRequest(request.getUrl());
                return response != null ? response : new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) Log.d("MotionParkSmoke", "console " + message.message() + " line=" + message.lineNumber());
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) Log.d("MotionParkSmoke", "permission origin=" + request.getOrigin() + " resources=" + java.util.Arrays.toString(request.getResources()));
                    Uri origin = request.getOrigin();
                    boolean trusted = "https".equals(origin.getScheme())
                            && "appassets.androidplatform.net".equals(origin.getHost())
                            && origin.getPort() == -1 && origin.getUserInfo() == null;
                    if (!trusted || request.getResources().length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(request.getResources()[0]) || pending != null) { request.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    else { pending = request; requestPermissions(new String[]{Manifest.permission.CAMERA}, 1); }
                });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) { if (pending == request) pending = null; }
        });
        web.loadUrl(HOME);
        // Diagnostic automation exists only in debug builds; no camera frame is logged.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 && getIntent().getBooleanExtra("smoke", false)) {
            web.postDelayed(() -> web.evaluateJavascript("document.querySelector('[data-game=catch]').click()", null), 5000);
            web.postDelayed(() -> web.evaluateJavascript("JSON.stringify({menu:!document.getElementById('menu').hidden,play:!document.getElementById('play').hidden,tracking:document.getElementById('tracking').textContent,error:document.getElementById('error').textContent,video:document.getElementById('camera').readyState})", result -> Log.d("MotionParkSmoke", "RESULT " + result)), 25000);
        }
    }
    @Override public void onRequestPermissionsResult(int code, @NonNull String[] permissions, @NonNull int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 1 && pending != null) { PermissionRequest request = pending; pending = null; if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else { request.deny(); Toast.makeText(this, "برای بازی اجازهٔ دوربین لازم است", Toast.LENGTH_LONG).show(); } }
    }
    @Override protected void onPause() {
        super.onPause();
        // Android may pause this activity while the camera permission dialog is
        // visible. Reloading here destroys the pending getUserMedia request.
        if (web != null && pending == null) { web.loadUrl(HOME); web.onPause(); }
    }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { if (pending != null) { pending.deny(); pending = null; } if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}
