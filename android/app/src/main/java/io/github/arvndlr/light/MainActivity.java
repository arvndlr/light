package io.github.arvndlr.light;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.ArrayList;

/**
 * Light for Android: a thin shell around the live Light web app (so it updates itself
 * with every website deploy) plus a small native bridge, window.LightNative, for the
 * things a website can't do — mainly reading screen time per app.
 */
public class MainActivity extends Activity {
    static final String HOST = "arvndlr.github.io";
    static final String START = "https://arvndlr.github.io/light/";
    private static final int FILE_REQ = 7;
    private static final int VOICE_REQ = 8;

    static volatile String pendingNudge; // set when opened from "Open Light instead?"
    private WebView web;
    private ValueCallback<Uri[]> fileCb;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        takeNudge(getIntent());
        web = new WebView(this);
        web.setBackgroundColor(0xFF080B16);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " LightAndroid/1");

        web.addJavascriptInterface(new Bridge(this), "LightNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String path = u.getPath() == null ? "" : u.getPath();
                if (HOST.equals(u.getHost()) && path.startsWith("/light")) return false; // stay in the app
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true; // other links open in the browser
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // <input type="file"> — used by "Import backup".
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(params.createIntent(), FILE_REQ);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(START);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeNudge(intent);
    }

    private void takeNudge(Intent i) {
        String n = i == null ? null : i.getStringExtra("nudge");
        if (n != null) { pendingNudge = n; i.removeExtra("nudge"); }
    }

    /** Is there a speech recognizer on this phone (usually Google's)? */
    boolean canListen() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).resolveActivity(getPackageManager()) != null;
    }

    /**
     * Voice log: the phone's own speech recognizer turns speech into text. It works offline when
     * the language's offline speech pack is installed (Google app / Speech Services). The text goes
     * back to the page as a 'lightnative-voice' event and nothing leaves Light.
     */
    void startVoice(String lang) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang == null || lang.isEmpty() ? "en-PH" : lang);
        i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Tell Light what you did");
        try {
            startActivityForResult(i, VOICE_REQ);
        } catch (Exception e) {
            sendVoice("");
        }
    }

    private void sendVoice(String text) {
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('lightnative-voice',{detail:" + JSONObject.quote(text) + "}))", null);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == VOICE_REQ) {
            ArrayList<String> r = res == RESULT_OK && data != null ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            sendVoice(r == null || r.isEmpty() ? "" : r.get(0));
            return;
        }
        if (req == FILE_REQ && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // Lets the page refresh screen time after the user returns (e.g. from granting usage access).
        web.evaluateJavascript("window.dispatchEvent(new Event('lightnative-resume'))", null);
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
