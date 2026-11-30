package com.studiobindahh.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * StudioBindahh updates on Android (the app is not in the Play Store):
 *   version()        → { name, code } of the installed app
 *   fetch({ url })   → { text } — the release's android.json (native, so no CORS)
 *   install({ url }) → downloads the APK, checks it is an APK, and opens Android's
 *                      installer. Android only accepts it when it is signed with the
 *                      same key as the installed app, and keeps the app's data.
 */
@CapacitorPlugin(name = "SBUpdate")
public class SBUpdatePlugin extends Plugin {

    @PluginMethod
    public void version(PluginCall call) {
        try {
            PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject r = new JSObject();
            r.put("name", p.versionName);
            r.put("code", Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode);
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void fetch(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("An https address is needed"); return; }
        new Thread(() -> {
            try {
                HttpURLConnection c = open(url);
                if (c.getResponseCode() == 404) { call.reject("No release yet", "404"); return; }
                if (c.getResponseCode() != 200) { call.reject("The update server answered " + c.getResponseCode()); return; }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) { copy(in, out, 1 << 20); }
                JSObject r = new JSObject(); r.put("text", out.toString("UTF-8")); call.resolve(r);
            } catch (Exception e) { call.reject("Could not check for updates: " + e.getMessage(), e); }
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("An https address is needed"); return; }
        new Thread(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                dir.mkdirs();
                File[] old = dir.listFiles(); if (old != null) for (File f : old) f.delete();
                File apk = new File(dir, "StudioBindahh-update.apk");
                HttpURLConnection c = open(url);
                if (c.getResponseCode() != 200) { call.reject("The download failed (" + c.getResponseCode() + ")"); return; }
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(apk)) { copy(in, out, 300L << 20); }
                if (getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0) == null) { apk.delete(); call.reject("The download is not a valid app file"); return; }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().runOnUiThread(() -> { getContext().startActivity(i); call.resolve(); });
            } catch (Exception e) { call.reject("Could not download the update: " + e.getMessage(), e); }
        }).start();
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);   // GitHub release links redirect (https → https)
        c.setConnectTimeout(15000); c.setReadTimeout(60000);
        c.setRequestProperty("User-Agent", "StudioBindahh-Updater");
        return c;
    }

    private static void copy(InputStream in, OutputStream out, long max) throws Exception {
        byte[] b = new byte[64 * 1024]; long n = 0; int k;
        while ((k = in.read(b)) > 0) { n += k; if (n > max) throw new Exception("too large"); out.write(b, 0, k); }
    }
}
