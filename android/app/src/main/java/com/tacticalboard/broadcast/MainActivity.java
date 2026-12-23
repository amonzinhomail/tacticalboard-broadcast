package com.tacticalboard.broadcast;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.net.URI;

public class MainActivity extends AppCompatActivity {

    private static final String PREFS_NAME = "tacticalboard_prefs";
    private static final String KEY_SERVER_URL = "server_url";

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout offlineOverlay;
    private TextView tvErrorDetail;
    private SharedPreferences prefs;

    private String currentUrl;
    private boolean pageHadError = false;
    private ValueCallback<Uri[]> filePathCallback;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePathCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Lock tablet strictly in horizontal (landscape) orientation
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        // Keep screen awake during live broadcast analysis
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        setContentView(R.layout.activity_main);
        enterImmersiveFullscreen();

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        currentUrl = prefs.getString(KEY_SERVER_URL, getString(R.string.default_url));

        webView = findViewById(R.id.webview);
        // Clear stale cached web assets whenever app version is upgraded
        int lastVer = prefs.getInt("last_version_code", 0);
        if (lastVer != BuildConfig.VERSION_CODE) {
            webView.clearCache(true);
            prefs.edit().putInt("last_version_code", BuildConfig.VERSION_CODE).apply();
        }
        progressBar = findViewById(R.id.progress_bar);
        offlineOverlay = findViewById(R.id.offline_overlay);
        tvErrorDetail = findViewById(R.id.tv_error_detail);

        ImageButton btnSettings = findViewById(R.id.btn_settings);
        Button btnRetry = findViewById(R.id.btn_retry);
        Button btnChangeUrl = findViewById(R.id.btn_change_url);

        configureWebView();

        btnSettings.setOnClickListener(v -> showSettingsDialog());
        btnSettings.setOnLongClickListener(v -> {
            reloadPage();
            return true;
        });
        btnRetry.setOnClickListener(v -> reloadPage());
        btnChangeUrl.setOnClickListener(v -> showSettingsDialog());

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Sair do TacticalBoard?")
                            .setMessage("Deseja fechar o controlador?")
                            .setPositiveButton("Sair", (d, w) -> finish())
                            .setNegativeButton("Continuar", null)
                            .show();
                }
            }
        });

        loadCurrentUrl();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        // Use native tablet CSS viewport (zero squishing/distortion across 4:3, 16:10, 20:9 tablets)
        s.setUseWideViewPort(false);
        s.setLoadWithOverviewMode(false);
        s.setTextZoom(100);
        s.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);

        // Lock zoom completely for accurate Apple Pencil / S-Pen / finger Telestrator drawing
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);

        webView.setBackgroundColor(getResources().getColor(R.color.broadcast_bg, getTheme()));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                pageHadError = false;
                progressBar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                progressBar.setVisibility(View.GONE);
                if (!pageHadError) {
                    offlineOverlay.setVisibility(View.GONE);
                }
                enterImmersiveFullscreen();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    pageHadError = true;
                    progressBar.setVisibility(View.GONE);
                    tvErrorDetail.setText(
                            "Endereço: " + currentUrl + "\nErro: " + error.getDescription()
                                    + "\n\nVerifique se o servidor está rodando no PC e se o tablet tem acesso à internet/rede."
                    );
                    offlineOverlay.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // Allow self-signed local LAN certificates (e.g. 192.168.x.x / 10.x.x.x / 172.16-31.x.x)
                // while keeping strict validation for public internet domains.
                String failedUrl = error.getUrl();
                if (isPrivateLanHost(failedUrl)) {
                    handler.proceed();
                } else {
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Aviso de Certificado SSL")
                            .setMessage("O certificado de " + failedUrl + " não pôde ser validado automaticamente. Deseja continuar mesmo assim?")
                            .setPositiveButton("Continuar", (d, w) -> handler.proceed())
                            .setNegativeButton("Cancelar", (d, w) -> handler.cancel())
                            .show();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    fileChooserLauncher.launch(intent);
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Erro ao abrir seletor de imagem", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });
    }

    private boolean isPrivateLanHost(String rawUrl) {
        try {
            String host = URI.create(rawUrl).getHost();
            if (host == null) return false;
            return host.equals("localhost")
                    || host.equals("127.0.0.1")
                    || host.startsWith("192.168.")
                    || host.startsWith("10.")
                    || host.startsWith("100.")
                    || host.startsWith("172.");
        } catch (Exception e) {
            return false;
        }
    }

    private void loadCurrentUrl() {
        offlineOverlay.setVisibility(View.GONE);
        pageHadError = false;
        webView.loadUrl(currentUrl);
    }

    private void reloadPage() {
        offlineOverlay.setVisibility(View.GONE);
        pageHadError = false;
        webView.reload();
        if (webView.getUrl() == null || webView.getUrl().isEmpty()) {
            webView.loadUrl(currentUrl);
        }
    }

    private void showSettingsDialog() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(currentUrl);
        input.setSelection(currentUrl.length());
        int pad = (int) (18 * getResources().getDisplayMetrics().density);

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(pad, pad / 2, pad, 0);

        TextView hint = new TextView(this);
        hint.setText("Endereço HTTPS ou HTTP do servidor (/control):");
        hint.setTextSize(12f);
        hint.setTextColor(0xFF94A3B8);
        container.addView(hint);
        container.addView(input);

        new AlertDialog.Builder(this)
                .setTitle("Servidor TacticalBoard")
                .setView(container)
                .setPositiveButton("Salvar e Abrir", (dialog, which) -> {
                    String entered = input.getText().toString().trim();
                    if (!entered.startsWith("http://") && !entered.startsWith("https://")) {
                        entered = "https://" + entered;
                    }
                    currentUrl = entered;
                    prefs.edit().putString(KEY_SERVER_URL, currentUrl).apply();
                    loadCurrentUrl();
                    enterImmersiveFullscreen();
                })
                .setNeutralButton("Padrão", (dialog, which) -> {
                    currentUrl = getString(R.string.default_url);
                    prefs.edit().putString(KEY_SERVER_URL, currentUrl).apply();
                    loadCurrentUrl();
                    enterImmersiveFullscreen();
                })
                .setNegativeButton("Recarregar", (dialog, which) -> {
                    reloadPage();
                    enterImmersiveFullscreen();
                })
                .show();
    }

    private void enterImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enterImmersiveFullscreen();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
        enterImmersiveFullscreen();
    }

    @Override
    protected void onPause() {
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
