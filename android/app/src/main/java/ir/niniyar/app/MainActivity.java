package ir.niniyar.app;

import android.Manifest;
import android.content.Intent;
import android.content.ClipData;
import android.provider.MediaStore;
import android.webkit.ValueCallback;
import java.io.File;
import java.io.IOException;
import androidx.core.content.FileProvider;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.graphics.Bitmap;
import android.widget.TextView;
import android.widget.Button;
import java.text.NumberFormat;
import java.util.Locale;
import android.widget.Toast;
import android.net.http.SslError;
import android.widget.ProgressBar;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;


/**
 * نی‌نی‌یار — پوستهٔ اندروید
 * ------------------------------------------------------------
 * این اپ فقط یک WebView کامل است که سایت را باز می‌کند، ولی برخلاف
 * «مرورگر داخلی مایکت» سه کار را درست انجام می‌دهد:
 *   ۱) درخواست دوربین/میکروفون صفحه را به خود اندروید پاس می‌دهد
 *      (onPermissionRequest) → پنجرهٔ اجازهٔ واقعی اندروید بالا می‌آید.
 *   ۲) دکمهٔ «بازگشت» گوشی صفحه‌های داخلی اپ را می‌بندد، نه کل اپ را.
 *   ۳) اگر اینترنت نبود، صفحهٔ آفلاین (Service Worker) لود می‌شود.
 */
public class MainActivity extends AppCompatActivity {

    /** آدرس برنامه — همان نسخهٔ GitHub Pages */
    private static final String HOME_URL = "https://navidsad1391-boop.github.io/Child/";

    /** کد درخواست مجوز اندروید */
    private static final int REQ_CAM_MIC = 101;
    private static final int REQ_FILE = 102;
    private static final int REQ_PHOTO_CAMERA = 103;
    private ValueCallback<Uri[]> fileCallback;
    private Uri photoUri;
    private File photoFile;

    private WebView web;
    private ProgressBar bar;
    private View loadingOverlay;
    private TextView loadingMessage, loadingPercent;
    private Button retryButton;
    private boolean loadFailed;
    /** درخواست معلق WebView تا وقتی کاربر به پنجرهٔ اندروید جواب بدهد */
    private PermissionRequest pendingRequest;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        setContentView(R.layout.activity_main);
        web = findViewById(R.id.web);
        bar = findViewById(R.id.bar);
        loadingOverlay = findViewById(R.id.loadingOverlay);
        loadingMessage = findViewById(R.id.loadingMessage);
        loadingPercent = findViewById(R.id.loadingPercent);
        retryButton = findViewById(R.id.retryButton);
        retryButton.setOnClickListener(v -> web.loadUrl(HOME_URL));

        setupWebView();


        // Reload on recreation so the overlay never waits for a restored page that emits no callbacks.
        web.loadUrl(HOME_URL);
    }

    private void showLoading() {
        loadFailed = false;
        web.setVisibility(View.INVISIBLE);
        loadingOverlay.setVisibility(View.VISIBLE);
        loadingMessage.setText(R.string.loading_message);
        retryButton.setVisibility(View.GONE);
        bar.setVisibility(View.VISIBLE);
        loadingPercent.setVisibility(View.VISIBLE);
        updateProgress(0);
    }

    private void updateProgress(int progress) {
        bar.setProgress(progress);
        loadingPercent.setText(NumberFormat.getIntegerInstance(new Locale("fa")).format(progress) + "٪");
    }

    private void showLoadError() {
        loadFailed = true;
        web.setVisibility(View.INVISIBLE);
        loadingOverlay.setVisibility(View.VISIBLE);
        loadingMessage.setText(R.string.load_error);
        bar.setVisibility(View.GONE);
        loadingPercent.setVisibility(View.GONE);
        retryButton.setVisibility(View.VISIBLE);
    }

    private void setupWebView() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " NiniyarNative/1");
        s.setDomStorageEnabled(true);            // localStorage: همهٔ داده‌های کودک
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        // content:// URIs returned by Android’s document picker and FileProvider.
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        WebView.setWebContentsDebuggingEnabled(false);

        web.setWebViewClient(new WebViewClient() {
            private boolean handleNavigation(Uri uri) {
                if ("https".equalsIgnoreCase(uri.getScheme()) &&
                        "navidsad1391-boop.github.io".equalsIgnoreCase(uri.getHost())) {
                    return false;
                }
                if (!"https".equalsIgnoreCase(uri.getScheme())) return true;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "برنامه‌ای برای باز کردن دانلود پیدا نشد", Toast.LENGTH_LONG).show();
                }
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleNavigation(Uri.parse(url));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && handleNavigation(request.getUrl());
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                if (url != null && url.startsWith("chrome-error:")) showLoadError();
                else showLoading();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (url != null && url.startsWith("chrome-error:")) showLoadError();
                if (!loadFailed) {
                    loadingOverlay.setVisibility(View.GONE);
                    view.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showLoadError();
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int code, String description, String failingUrl) {
                if (Build.VERSION.SDK_INT < 23 && failingUrl != null && failingUrl.equals(view.getUrl())) showLoadError();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) showLoadError();
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                if (error.getUrl() != null && error.getUrl().equals(view.getUrl())) showLoadError();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int p) {
                if (!loadFailed && loadingOverlay.getVisibility() == View.VISIBLE) updateProgress(p);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                boolean image = false;
                for (String type : params.getAcceptTypes()) {
                    if (type != null && type.startsWith("image/")) image = true;
                }
                if (params.isCaptureEnabled() && image) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            != PackageManager.PERMISSION_GRANTED) {
                        ActivityCompat.requestPermissions(MainActivity.this,
                                new String[]{Manifest.permission.CAMERA}, REQ_PHOTO_CAMERA);
                    } else {
                        launchPhotoCamera();
                    }
                } else {
                    try {
                        Intent chooser = params.createIntent();
                        chooser.addCategory(Intent.CATEGORY_OPENABLE);
                        startActivityForResult(chooser, REQ_FILE);
                    } catch (Exception e) {
                        finishFileSelection(null);
                        Toast.makeText(MainActivity.this, "انتخاب فایل در این گوشی باز نشد", Toast.LENGTH_LONG).show();
                    }
                }
                return true;
            }

            /* ---------------- قلب ماجرا ----------------
               صفحه از ما دوربین/میکروفون می‌خواهد؛ ما اول اجازهٔ اندروید
               را می‌گیریم، بعد به صفحه «grant» می‌دهیم. */
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (Build.VERSION.SDK_INT < 23) {
                        request.grant(request.getResources());
                        return;
                    }
                    boolean needCam = false, needMic = false;
                    for (String r : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) needCam = true;
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) needMic = true;
                    }

                    boolean camOk = !needCam || ContextCompat.checkSelfPermission(
                            MainActivity.this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
                    boolean micOk = !needMic || ContextCompat.checkSelfPermission(
                            MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;

                    if (camOk && micOk) {
                        request.grant(request.getResources());
                        return;
                    }

                    pendingRequest = request;
                    java.util.ArrayList<String> perms = new java.util.ArrayList<>();
                    if (needCam && !camOk) perms.add(Manifest.permission.CAMERA);
                    if (needMic && !micOk) perms.add(Manifest.permission.RECORD_AUDIO);
                    ActivityCompat.requestPermissions(MainActivity.this,
                            perms.toArray(new String[0]), REQ_CAM_MIC);
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                pendingRequest = null;
            }
        });
    }

    private void launchPhotoCamera() {
        try {
            File dir = new File(getCacheDir(), "album-camera");
            if (!dir.exists() && !dir.mkdirs()) throw new IOException("Cannot create camera cache");
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            photoFile = File.createTempFile("photo-", ".jpg", dir);
            photoUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", photoFile);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
            intent.setClipData(ClipData.newRawUri("photo", photoUri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(intent, REQ_FILE);
        } catch (Exception e) {
            finishFileSelection(null);
            Toast.makeText(this, "دوربین باز نشد؛ گالری را امتحان کنید", Toast.LENGTH_LONG).show();
        }
    }

    private void finishFileSelection(Uri[] result) {
        ValueCallback<Uri[]> callback = fileCallback;
        fileCallback = null;
        if (callback != null) callback.onReceiveValue(result);
        photoUri = null;
        photoFile = null;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE || fileCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK) {
            if (photoUri != null && photoFile != null && photoFile.length() > 0) {
                result = new Uri[]{photoUri};
            } else if (photoUri == null) {
                result = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            }
        }
        finishFileSelection(result);
    }

    /* نتیجهٔ پنجرهٔ اجازهٔ اندروید */
    @Override
    public void onRequestPermissionsResult(int code, @NonNull String[] perms, @NonNull int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == REQ_PHOTO_CAMERA) {
            if (fileCallback == null) return;
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) launchPhotoCamera();
            else {
                finishFileSelection(null);
                Toast.makeText(this, "اجازهٔ دوربین داده نشد؛ می‌توانید عکس را از گالری انتخاب کنید", Toast.LENGTH_LONG).show();
            }
            return;
        }
        if (code != REQ_CAM_MIC || pendingRequest == null) return;

        boolean allOk = true;
        for (int r : results) {
            if (r != PackageManager.PERMISSION_GRANTED) allOk = false;
        }
        try {
            if (allOk) {
                pendingRequest.grant(pendingRequest.getResources());
            } else {
                // اجازه نداد — از صفحه عذرخواهی نکن؛ پیام خودش را نشان می‌دهد
                pendingRequest.deny();
            }
        } catch (Exception ignored) { }
        pendingRequest = null;
    }

    /* دکمهٔ برگشت گوشی: اول داخل صفحه، بعد اپ */
    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() {
        /* دوربین/میکروفون را وقتی اپ به پس‌زمینه رفت آزاد کن تا
           برنامهٔ دیگری (یا دوربین خود گوشی) قفل نشود */
        if (web != null) {
            web.onPause();
            web.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.resumeTimers();
        }
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) finishFileSelection(null);
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
