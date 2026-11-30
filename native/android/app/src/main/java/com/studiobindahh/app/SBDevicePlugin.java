package com.studiobindahh.app;

import android.app.Activity;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * What an installed app can do that a web page cannot:
 *   keepAwake({ on })        keep the screen on (live desks, presentations, table reads). The web's
 *                            Wake Lock API does not exist in Android's WebView.
 *   bars({ color, light })   colour the strips behind the status and navigation bars to match the app,
 *                            with dark icons on a light colour and light icons on a dark one
 *   fullscreen({ on })       hide the system bars (presentations); a swipe from the edge shows them
 */
@CapacitorPlugin(name = "SBDevice")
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

    private interface Job { void run(Activity a); }

    private void ui(PluginCall call, Job job) {
        Activity a = getActivity();
        if (a == null) { call.reject("No window"); return; }
        a.runOnUiThread(() -> {
            try { job.run(a); call.resolve(); } catch (Exception e) { call.reject(e.getMessage(), e); }
        });
    }
}
