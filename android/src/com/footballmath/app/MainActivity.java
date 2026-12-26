package com.footballmath.app;

/* Football Math for Android / Fire tablets: a full-screen WebView around the same game files as the website.
   - The game is served from files built into the APK (assets/www), at https://appassets.androidplatform.net/,
     so it works with no internet at all. Saved progress (localStorage) lives in the app's own storage.
   - When online, it checks the live site for a newer release (?v= in index.html). If there is one it downloads
     the files into filesDir/www-next and switches to them the NEXT time the app starts (never mid-game).
     Downloaded files are used before the built-in ones. Installing a new APK clears downloaded files.
   - The website's service worker (sw.js) is not used inside the app. Links away from the game are blocked. */

import android.app.Activity;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String LIVE = "https://speiser11.github.io/football-math/";
    static final Pattern VER = Pattern.compile("\\?v=([0-9][0-9.]*)");

    WebView web;
    File www, next, tmp;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        www = new File(getFilesDir(), "www");
        next = new File(getFilesDir(), "www-next");
        tmp = new File(getFilesDir(), "www-tmp");

        // A newly installed APK has newer built-in files: forget anything downloaded by the old one.
        try {
            long installed = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
            SharedPreferences prefs = getSharedPreferences("app", MODE_PRIVATE);
            if (prefs.getLong("installed", 0) != installed) {
                deleteTree(www); deleteTree(next); deleteTree(tmp);
                prefs.edit().putLong("installed", installed).apply();
            }
        } catch (Exception e) { /* keep going */ }
        // Switch to an update downloaded last time.
        if (new File(next, "index.html").isFile()) { deleteTree(www); next.renameTo(www); }

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff060a12);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r.getUrl()); }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, String url) { return serve(Uri.parse(url)); }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) { return !HOST.equals(Uri.parse(url).getHost()); }
        });
        if (Build.VERSION.SDK_INT >= 24) {
            ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return missing(); }
            });
        }
        setContentView(web);
        hideBars();
        web.loadUrl("https://" + HOST + "/index.html");

        new Thread(new Runnable() { public void run() { checkForUpdate(); } }).start();
    }

    // ---------- serving the game files ----------
    WebResourceResponse serve(Uri u) {
        String host = u.getHost();
        if ("fonts.googleapis.com".equals(host)) return file("fonts/fonts.css");   // fonts are built in
        if (!HOST.equals(host)) return null;                                        // anything else: normal network
        String path = u.getPath();
        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
        return file(path.substring(1));
    }

    WebResourceResponse file(String rel) {
        if (rel.contains("..") || rel.equals("sw.js")) return missing();
        try {
            InputStream in;
            File f = new File(www, rel);
            if (f.isFile()) in = new FileInputStream(f);
            else in = getAssets().open("www/" + rel);
            WebResourceResponse r = new WebResourceResponse(mime(rel), rel.endsWith(".mp3") || rel.endsWith(".png") || rel.endsWith(".woff2") ? null : "utf-8", in);
            r.setResponseHeaders(Collections.singletonMap("Access-Control-Allow-Origin", "*"));
            return r;
        } catch (Exception e) {
            return missing();
        }
    }

    static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    // ---------- updating from the website ----------
    void checkForUpdate() {
        try {
            String html = new String(get(LIVE + "index.html?t=" + System.currentTimeMillis()), "UTF-8");
            String live = match(VER, html);
            String mine = match(VER, readCurrentIndex());
            if (live == null || live.equals(mine)) return;

            Set<String> files = new LinkedHashSet<String>();
            Matcher m = Pattern.compile("(?:href|src)=\"((?:css|js)/[^\"?]+)").matcher(html);
            while (m.find()) files.add(m.group(1));
            String sw = new String(get(LIVE + "sw.js?v=" + live), "UTF-8");     // its EXTRA list names sounds, icons...
            m = Pattern.compile("'([A-Za-z0-9_/-]+\\.(?:mp3|png|json))'").matcher(sw);
            while (m.find()) files.add(m.group(1));
            if (files.isEmpty()) return;

            deleteTree(tmp);
            for (String f : files) save(new File(tmp, f), get(LIVE + f + "?v=" + live));
            save(new File(tmp, "index.html"), html.getBytes("UTF-8"));
            deleteTree(next);
            tmp.renameTo(next);                     // used the next time the app starts
        } catch (Exception e) {
            deleteTree(tmp);                        // offline or a failed download: keep what we have
        }
    }

    String readCurrentIndex() {
        try {
            File f = new File(www, "index.html");
            InputStream in = f.isFile() ? new FileInputStream(f) : getAssets().open("www/index.html");
            return new String(readAll(in), "UTF-8");
        } catch (Exception e) { return ""; }
    }

    static byte[] get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(15000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode() + " " + url);
            return readAll(c.getInputStream());
        } finally { c.disconnect(); }
    }

    static byte[] readAll(InputStream in) throws Exception {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } finally { in.close(); }
    }

    static void save(File f, byte[] data) throws Exception {
        f.getParentFile().mkdirs();
        OutputStream out = new FileOutputStream(f);
        try { out.write(data); } finally { out.close(); }
    }

    static String match(Pattern p, String s) {
        Matcher m = p.matcher(s);
        return m.find() ? m.group(1) : null;
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }

    // ---------- full screen, pause/resume ----------
    void hideBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @Override
    protected void onPause() {
        // Stop the game's sound when the tablet sleeps or he leaves the app (the next tap turns it back on).
        web.evaluateJavascript("try{if(typeof AC!=='undefined'&&AC)AC.suspend();if(typeof musicStop==='function')musicStop();if(typeof silentEl!=='undefined'&&silentEl)silentEl.pause();}catch(e){}", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        hideBars();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
