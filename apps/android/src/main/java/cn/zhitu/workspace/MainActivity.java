package cn.zhitu.workspace;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import android.window.OnBackInvokedDispatcher;

public final class MainActivity extends Activity {
    private static final int PICK_FILE = 10;
    private static final String HOME = BuildConfig.ORIGIN + "/workspace/home";
    private static final Uri SERVER = Uri.parse(BuildConfig.ORIGIN);
    private final DesktopLink desktop = new DesktopLink();
    private WebView web;
    private ProgressBar progress;
    private LinearLayout offline;
    private ValueCallback<Uri[]> upload;
    private boolean failed;

    private boolean sameServer(Uri uri) {
        return SERVER.getScheme().equals(uri.getScheme())
            && SERVER.getEncodedAuthority().equals(uri.getEncodedAuthority());
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(250,250,246));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, w) -> {
                Insets bars = w.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        root.addView(web);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, new FrameLayout.LayoutParams(-1, dp(5), Gravity.TOP));
        offline = new LinearLayout(this);
        offline.setGravity(Gravity.CENTER);
        offline.setOrientation(LinearLayout.VERTICAL);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.sprout);
        offline.addView(mark, dp(72), dp(72));
        TextView message = new TextView(this);
        message.setGravity(Gravity.CENTER);
        message.setText(R.string.offline);
        message.setTextSize(17);
        message.setPadding(0,dp(24),0,dp(16));
        offline.addView(message);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(v -> loadHome());
        offline.addView(retry);
        offline.setVisibility(View.GONE);
        root.addView(offline);
        setContentView(root);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (sameServer(url)) return false;
                if (request.isForMainFrame() && request.hasGesture()
                    && ("https".equals(url.getScheme()) || "http".equals(url.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                    catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showOffline();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 500) showOffline();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int percent) {
                progress.setProgress(percent);
                progress.setVisibility(failed || percent == 100 ? View.GONE : View.VISIBLE);
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (view.getUrl() == null || !sameServer(Uri.parse(view.getUrl()))) return false;
                if (upload != null) upload.onReceiveValue(null);
                upload = result;
                try { startActivityForResult(params.createIntent(), PICK_FILE); }
                catch (ActivityNotFoundException e) { finishPick(null); }
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
        if (!desktop.start()) showOffline();
        else if (state == null || web.restoreState(state) == null) loadHome();
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }

    private void loadHome() {
        if (!desktop.start()) { showOffline(); return; }
        failed = false;
        offline.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(HOME);
    }

    private void showOffline() {
        failed = true;
        web.setVisibility(View.GONE);
        progress.setVisibility(View.GONE);
        offline.setVisibility(View.VISIBLE);
    }

    private void finishPick(Uri[] files) {
        if (upload == null) return;
        if (files != null) {
            for (Uri file : files) {
                if (file == null || !"content".equals(file.getScheme())) { files = null; break; }
            }
        }
        upload.onReceiveValue(files);
        upload = null;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE) finishPick(WebChromeClient.FileChooserParams.parseResult(result, data));
    }

    private void navigateBack() {
        if (!failed && web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    @Override public void onBackPressed() { navigateBack(); }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (!failed) web.saveState(state);
    }

    @Override protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override protected void onDestroy() {
        finishPick(null);
        ((FrameLayout)web.getParent()).removeView(web);
        web.destroy();
        desktop.close();
        super.onDestroy();
    }
}
