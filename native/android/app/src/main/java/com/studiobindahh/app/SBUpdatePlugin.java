package com.studiobindahh.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * StudioBindahh updates on Android (the app is not in the Play Store). The page decides when;
 * this plugin does the parts that must be native and must be safe:
 *
 *   version()                → { name, code } of the installed app
 *   network()                → { online, metered } (big downloads wait for unmetered networks)
 *   info({ url })            → { text } — the release's android.json, fetched natively (no CORS)
 *   download({ url, versionCode, sha256, size })
 *                            → { ready: true } once the APK is on this device and verified.
 *                              Resumes a broken download, retries network failures, and reports
 *                              progress as "progress" events { loaded, total }.
 *   install({ versionCode }) → opens Android's installer for that verified download (asks for the
 *                              "install unknown apps" permission first when it is missing: rejects
 *                              with code PERMISSION after opening that settings screen)
 *   cleanup()                → removes downloads that are no longer newer than the installed app
 *
 * Security: every address must be https on GitHub (release links redirect to GitHub's download
 * hosts, and each hop is checked). A download is only handed to the installer when its SHA-256
 * matches the release info, it is this app (same package), it is the expected, newer version, and
 * it is signed with the same certificate as the installed app. Android checks the signature
 * again itself, and keeps the app's data.
 */
@CapacitorPlugin(name = "SBUpdate")
public class SBUpdatePlugin extends Plugin {

    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList(
            "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"));
    private static final long MAX_APK = 300L << 20;
    private static final AtomicBoolean busy = new AtomicBoolean(false);

    /* ---------- what is installed, and the network ---------- */

    @PluginMethod
    public void version(PluginCall call) {
        try {
            PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject r = new JSObject();
            r.put("name", p.versionName);
            r.put("code", codeOf(p));
            call.resolve(r);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void network(PluginCall call) {
        JSObject r = new JSObject();
        boolean online = false, metered = true;
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                metered = cm.isActiveNetworkMetered();
                if (Build.VERSION.SDK_INT >= 23) {
                    NetworkCapabilities nc = cm.getNetworkCapabilities(cm.getActiveNetwork());
                    online = nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
                } else {
                    android.net.NetworkInfo ni = cm.getActiveNetworkInfo();
                    online = ni != null && ni.isConnected();
                }
            }
        } catch (Exception e) { online = true; }   // unknown: let the request itself find out
        r.put("online", online);
        r.put("metered", metered);
        call.resolve(r);
    }

    /* ---------- the release info ---------- */

    @PluginMethod
    public void info(PluginCall call) {
        final String url = call.getString("url");
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = open(url, -1);
                int status = c.getResponseCode();
                if (status == 404) { call.reject("No release yet", "NO_RELEASE"); return; }
                if (status != 200) { call.reject("The update server answered " + status, "HTTP"); return; }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) { copy(in, out, 1 << 20, null); }
                JSObject r = new JSObject();
                r.put("text", out.toString("UTF-8"));
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Could not check for updates: " + e.getMessage(), "NETWORK", e);
            } finally { if (c != null) c.disconnect(); }
        }).start();
    }

    /* ---------- downloading and checking the APK ---------- */

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        final long code = num(call, "versionCode");
        final String sha = call.getString("sha256", "");
        final long size = num(call, "size");
        if (code <= 0) { call.reject("The release info has no version code", "BAD_INFO"); return; }
        if (!busy.compareAndSet(false, true)) { call.reject("An update is already downloading", "BUSY"); return; }
        new Thread(() -> {
            try {
                if (code <= installedCode()) { call.reject("This version is already installed", "CURRENT"); return; }
                File apk = apkFile(code);
                if (apk.exists()) {   // downloaded earlier: still good?
                    try { verify(apk, code, sha); JSObject r = new JSObject(); r.put("ready", true); call.resolve(r); return; }
                    catch (Exception stale) { apk.delete(); }
                }
                File part = new File(apk.getPath() + ".part");
                Exception last = null;
                for (int attempt = 0; attempt < 4; attempt++) {
                    if (attempt > 0) Thread.sleep(attempt * 3000L);
                    try { fetchTo(url, part, size); last = null; break; }
                    catch (IOException e) { last = e; }   // a network failure: try again, resuming where it stopped
                }
                if (last != null) throw last;
                try { verify(part, code, sha); }
                catch (Exception bad) { part.delete(); throw bad; }   // never resume from a bad file
                if (!part.renameTo(apk)) throw new IOException("could not keep the download");
                JSObject r = new JSObject(); r.put("ready", true); call.resolve(r);
            } catch (Exception e) {
                call.reject("Could not download the update: " + e.getMessage(), "DOWNLOAD", e);
            } finally { busy.set(false); }
        }).start();
    }

    /** download into `part`, continuing a partial file when the server allows it */
    private void fetchTo(String url, File part, long size) throws Exception {
        long have = part.exists() ? part.length() : 0;
        if (size > 0 && have > size) { part.delete(); have = 0; }
        HttpURLConnection c = open(url, have);
        try {
            int status = c.getResponseCode();
            boolean append = status == 206 && have > 0;
            if (status == 416 && size > 0 && have == size) return;   // already complete
            if (status >= 500) throw new IOException("the download server answered " + status);   // worth retrying
            if (status != 200 && !append) throw new Exception("the download server answered " + status);
            if (!append) have = 0;
            long len = c.getContentLengthLong(), total = len > 0 ? have + len : size;
            if (total > MAX_APK) throw new Exception("the download is too large");
            final long base = have, all = total;
            final long[] lastTick = { 0 };
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part, append)) {
                copy(in, out, MAX_APK - base, n -> {
                    long now = System.currentTimeMillis();
                    if (now - lastTick[0] < 250) return;
                    lastTick[0] = now;
                    JSObject p = new JSObject(); p.put("loaded", base + n); p.put("total", all);
                    notifyListeners("progress", p);
                });
            }
            if (size > 0 && part.length() != size) throw new IOException("the download stopped early");
        } finally { c.disconnect(); }
    }

    /** the file must be the expected, newer version of this app, signed like this app, with the published checksum */
    private void verify(File f, long code, String sha) throws Exception {
        if (sha != null && !sha.isEmpty() && !sha.equalsIgnoreCase(sha256(f))) throw new Exception("the download is damaged (checksum)");
        PackageManager pm = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo a = pm.getPackageArchiveInfo(f.getPath(), flags);
        if (a == null) throw new Exception("the download is not a valid app file");
        if (!getContext().getPackageName().equals(a.packageName)) throw new Exception("the download is a different app");
        if (codeOf(a) != code) throw new Exception("the download is not the expected version");
        if (code <= installedCode()) throw new Exception("the download is not newer than this app");
        Set<String> theirs = certs(a), ours = certs(pm.getPackageInfo(getContext().getPackageName(), flags));
        /* when a device cannot read the archive's certificates, Android's installer still refuses a different signer */
        if (!theirs.isEmpty() && !ours.isEmpty()) {
            theirs.retainAll(ours);
            if (theirs.isEmpty()) throw new Exception("the download is not signed by StudioBindahh (a different key)");
        }
    }

    /* ---------- installing ---------- */

    @PluginMethod
    public void install(PluginCall call) {
        final long code = num(call, "versionCode");
        File apk = apkFile(code);
        if (code <= 0 || !apk.exists()) { call.reject("The update has not been downloaded", "MISSING"); return; }
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { ctx.startActivity(s); } catch (Exception ignored) { }
            call.reject("Allow StudioBindahh to install updates, then come back", "PERMISSION");
            return;
        }
        new Thread(() -> {
            try {
                verify(apk, code, null);   // the file could have been touched since it was checked
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().runOnUiThread(() -> {
                    try { ctx.startActivity(i); call.resolve(); }
                    catch (Exception e) { call.reject("Could not open the installer: " + e.getMessage(), "INSTALLER", e); }
                });
            } catch (Exception e) {
                apk.delete();
                call.reject("The update could not be checked: " + e.getMessage(), "VERIFY", e);
            }
        }).start();
    }

    @PluginMethod
    public void cleanup(PluginCall call) {
        int removed = 0;
        try {
            long cur = installedCode(), week = 7L * 24 * 3600 * 1000, now = System.currentTimeMillis();
            File[] files = dir().listFiles();
            if (files != null) for (File f : files) {
                String n = f.getName();
                long c = 0;
                try { c = Long.parseLong(n.replaceAll("[^0-9]", "")); } catch (Exception ignored) { }
                boolean done = c > 0 && c <= cur, oldPart = n.endsWith(".part") && now - f.lastModified() > week;
                if ((done || oldPart || c == 0) && f.delete()) removed++;
            }
            /* earlier versions downloaded into the cache folder */
            File legacy = new File(getContext().getCacheDir(), "updates");
            File[] old = legacy.listFiles();
            if (old != null) for (File f : old) if (f.delete()) removed++;
            legacy.delete();
        } catch (Exception ignored) { }
        JSObject r = new JSObject(); r.put("removed", removed); call.resolve(r);
    }

    /* ---------- helpers ---------- */

    /** a whole number from the page (JSON numbers arrive as Integer, Long or Double) */
    private static long num(PluginCall call, String name) {
        Object v = call.getData().opt(name);
        if (v instanceof Number) return ((Number) v).longValue();
        try { return v == null ? 0 : Long.parseLong(v.toString()); } catch (Exception e) { return 0; }
    }

    private File dir() { File d = new File(getContext().getFilesDir(), "updates"); d.mkdirs(); return d; }
    private File apkFile(long code) { return new File(dir(), "StudioBindahh-" + code + ".apk"); }

    private long installedCode() throws Exception {
        return codeOf(getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0));
    }

    @SuppressWarnings("deprecation")
    private static long codeOf(PackageInfo p) { return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode; }

    @SuppressWarnings("deprecation")
    private static Set<String> certs(PackageInfo p) throws Exception {
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= 28) {
            SigningInfo si = p.signingInfo;
            if (si != null) sigs = si.hasMultipleSigners() ? si.getApkContentsSigners() : si.getSigningCertificateHistory();
        } else sigs = p.signatures;
        Set<String> out = new HashSet<>();
        if (sigs != null) for (Signature s : sigs) out.add(hex(MessageDigest.getInstance("SHA-256").digest(s.toByteArray())));
        return out;
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] b = new byte[64 * 1024]; int k;
        try (InputStream in = new FileInputStream(f)) { while ((k = in.read(b)) > 0) md.update(b, 0, k); }
        return hex(md.digest());
    }

    private static String hex(byte[] d) {
        StringBuilder s = new StringBuilder();
        for (byte x : d) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.toString();
    }

    /** an https connection to GitHub, following redirects one hop at a time so every host is checked */
    private static HttpURLConnection open(String url, long from) throws Exception {
        String at = url;
        for (int hop = 0; hop < 6; hop++) {
            URL u = new URL(at);
            if (!"https".equals(u.getProtocol()) || !HOSTS.contains(u.getHost().toLowerCase(Locale.ROOT)))
                throw new Exception("refusing an update address outside GitHub: " + u.getHost());
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "StudioBindahh-Updater");
            c.setRequestProperty("Accept-Encoding", "identity");   // byte counts and resuming need the raw file
            if (from > 0) c.setRequestProperty("Range", "bytes=" + from + "-");
            int s = c.getResponseCode();
            if (s >= 300 && s < 400) {
                String next = c.getHeaderField("Location");
                c.disconnect();
                if (next == null) throw new Exception("a redirect without an address");
                at = new URL(u, next).toString();
                continue;
            }
            return c;
        }
        throw new Exception("too many redirects");
    }

    private interface Tick { void at(long n); }

    private static void copy(InputStream in, OutputStream out, long max, Tick tick) throws Exception {
        byte[] b = new byte[64 * 1024]; long n = 0; int k;
        while ((k = in.read(b)) > 0) {
            n += k;
            if (n > max) throw new Exception("too large");
            out.write(b, 0, k);
            if (tick != null) tick.at(n);
        }
    }
}
