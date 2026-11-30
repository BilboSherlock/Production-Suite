package com.studiobindahh.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

/**
 * What an installed app can do that a web page cannot:
 *   keepAwake({ on })        keep the screen on (live desks, presentations, table reads). The web's
 *                            Wake Lock API does not exist in Android's WebView.
 *   bars({ color, light })   colour the strips behind the status and navigation bars to match the app,
 *                            with dark icons on a light colour and light icons on a dark one
 *   fullscreen({ on })       hide the system bars (presentations); a swipe from the edge shows them
 *   scan({ port })           find computers on this Wi-Fi with that port open (OBS's WebSocket server)
 *                            → { ip, prefix, hosts: [{ ip, name }] }. A web page can't do this: it
 *                            doesn't know its own address, and it can't try 254 addresses quickly.
 *   scanQr()                 scan a QR code (OBS's Show Connect Info) → { text }. Google's scanner from
 *                            Play services: it needs no camera permission and adds nothing to the APK.
 *   alertPermission()        ask once to show notifications (Android 13+) → { granted }
 *   alert({ title, body, tag, notify, buzz })
 *                            tell the person something went wrong: a buzz, and (notify) a notification
 *                            that opens the app — for when the tablet is in a pocket or another app
 */
@CapacitorPlugin(name = "SBDevice", permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class SBDevicePlugin extends Plugin {

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        ui(call, a -> {
            if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @PluginMethod
    public void bars(PluginCall call) {
        final String color = call.getString("color", "#0f1217");
        final boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));
        final int c;
        try { c = Color.parseColor(color); } catch (Exception e) { call.reject("Not a colour: " + color); return; }
        ui(call, a -> {
            View host = (View) getBridge().getWebView().getParent();
            if (host != null) host.setBackgroundColor(c);
            a.getWindow().getDecorView().setBackgroundColor(c);
            WindowInsetsControllerCompat w = WindowCompat.getInsetsController(a.getWindow(), a.getWindow().getDecorView());
            w.setAppearanceLightStatusBars(light);
            w.setAppearanceLightNavigationBars(light);
        });
    }

    @PluginMethod
    public void fullscreen(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        ui(call, a -> {
            Window win = a.getWindow();
            WindowInsetsControllerCompat w = WindowCompat.getInsetsController(win, win.getDecorView());
            w.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (on) w.hide(WindowInsetsCompat.Type.systemBars()); else w.show(WindowInsetsCompat.Type.systemBars());
        });
    }

    /** the Wi-Fi (or wired) network and this device's IPv4 address on it, or null */
    private Object[] lan() {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return null;
        List<Network> nets = new ArrayList<>();
        Network active = cm.getActiveNetwork(); if (active != null) nets.add(active);
        for (Network n : cm.getAllNetworks()) if (!n.equals(active)) nets.add(n);
        for (Network n : nets) {
            NetworkCapabilities nc = cm.getNetworkCapabilities(n);
            if (nc == null || !(nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || nc.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))) continue;
            LinkProperties lp = cm.getLinkProperties(n); if (lp == null) continue;
            for (LinkAddress la : lp.getLinkAddresses()) {
                InetAddress a = la.getAddress();
                if (a instanceof Inet4Address && !a.isLoopbackAddress() && !a.isLinkLocalAddress()) return new Object[]{ n, a, la.getPrefixLength() };
            }
        }
        return null;
    }

    private static String ip(int v) { return ((v >>> 24) & 255) + "." + ((v >>> 16) & 255) + "." + ((v >>> 8) & 255) + "." + (v & 255); }

    @PluginMethod
    public void scan(PluginCall call) {
        final int port = call.getInt("port", 4455);
        if (port < 1 || port > 65535) { call.reject("Not a port: " + port); return; }
        new Thread(() -> {
            Object[] l = lan();
            if (l == null) { call.reject("This tablet isn’t on Wi-Fi.", "NO_WIFI"); return; }
            final Network net = (Network) l[0];
            byte[] b = ((InetAddress) l[1]).getAddress();
            int self = ((b[0] & 255) << 24) | ((b[1] & 255) << 16) | ((b[2] & 255) << 8) | (b[3] & 255);
            int prefix = (Integer) l[2];
            /* the local subnet, at most 254 addresses: a bigger network is searched around this tablet's /24 */
            int bits = Math.max(24, Math.min(30, prefix)), mask = -1 << (32 - bits), base = self & mask, size = 1 << (32 - bits);
            ExecutorService pool = Executors.newFixedThreadPool(48);
            List<Future<String>> jobs = new ArrayList<>();
            for (int i = 1; i < size - 1; i++) {
                final int addr = base + i; if (addr == self) continue;
                jobs.add(pool.submit(() -> {
                    try (Socket s = net.getSocketFactory().createSocket()) {
                        s.connect(new InetSocketAddress(ip(addr), port), 400);
                        return ip(addr);
                    } catch (Exception e) { return null; }
                }));
            }
            List<String> found = new ArrayList<>();
            for (Future<String> f : jobs) { try { String r = f.get(5, TimeUnit.SECONDS); if (r != null) found.add(r); } catch (Exception e) { } }
            /* the computers' names, where the network knows them (quickly, or not at all) */
            List<Future<String>> names = new ArrayList<>();
            for (String h : found) names.add(pool.submit(() -> { try { String n = InetAddress.getByName(h).getCanonicalHostName(); return n == null || n.equals(h) ? "" : n; } catch (Exception e) { return ""; } }));
            JSArray hosts = new JSArray();
            for (int i = 0; i < found.size(); i++) {
                String name = ""; try { name = names.get(i).get(1500, TimeUnit.MILLISECONDS); } catch (Exception e) { }
                JSObject h = new JSObject(); h.put("ip", found.get(i)); h.put("name", name); hosts.put(h);
            }
            pool.shutdownNow();
            JSObject out = new JSObject(); out.put("ip", ip(self)); out.put("prefix", prefix); out.put("hosts", hosts);
            call.resolve(out);
        }, "sb-scan").start();
    }

    @PluginMethod
    public void scanQr(PluginCall call) {
        Activity a = getActivity(); if (a == null) { call.reject("No window"); return; }
        GmsBarcodeScannerOptions o = new GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build();
        GmsBarcodeScanning.getClient(a, o).startScan()
            .addOnSuccessListener(b -> { JSObject r = new JSObject(); r.put("text", b.getRawValue() == null ? "" : b.getRawValue()); call.resolve(r); })
            .addOnCanceledListener(() -> call.reject("Cancelled", "CANCELLED"))
            .addOnFailureListener(e -> call.reject("Couldn’t open the scanner: " + e.getMessage(), "FAILED"));
    }

    private static final String CHANNEL = "obs-alerts";

    @PluginMethod
    public void alertPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) { granted(call); return; }
        requestPermissionForAlias("notifications", call, "alertPermDone");
    }
    @PermissionCallback
    private void alertPermDone(PluginCall call) { granted(call); }
    private void granted(PluginCall call) {
        JSObject r = new JSObject(); r.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled()); call.resolve(r);
    }

    @PluginMethod
    public void alert(PluginCall call) {
        Context c = getContext();
        if (Boolean.TRUE.equals(call.getBoolean("buzz", true))) {
            Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createWaveform(new long[]{ 0, 180, 120, 180 }, -1));
        }
        if (Boolean.TRUE.equals(call.getBoolean("notify", false)) && NotificationManagerCompat.from(c).areNotificationsEnabled()) {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "OBS alerts", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Problems the app spots in OBS's picture and sound while recording or streaming");
                ch.enableVibration(true);
                nm.createNotificationChannel(ch);
            }
            Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (open != null) open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = open == null ? null : PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            String tag = call.getString("tag", "obs");
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_notify_error)
                .setContentTitle(call.getString("title", "OBS"))
                .setContentText(call.getString("body", ""))
                .setStyle(new NotificationCompat.BigTextStyle().bigText(call.getString("body", "")))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true);
            if (pi != null) b.setContentIntent(pi);
            try { NotificationManagerCompat.from(c).notify(tag, 1, b.build()); } catch (SecurityException e) { /* permission withdrawn */ }
        }
        call.resolve();
    }

    private interface Job { void run(Activity a); }

    private void ui(PluginCall call, Job job) {
        Activity a = getActivity();
        if (a == null) { call.reject("No window"); return; }
        a.runOnUiThread(() -> {
            try { job.run(a); call.resolve(); } catch (Exception e) { call.reject(e.getMessage(), e); }
        });
    }
}
