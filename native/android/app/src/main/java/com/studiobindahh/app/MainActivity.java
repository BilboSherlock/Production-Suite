package com.studiobindahh.app;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SBPrintPlugin.class);   // printing (see SBPrintPlugin)
        registerPlugin(SBUpdatePlugin.class);  // updates (see SBUpdatePlugin)
        registerPlugin(SBDevicePlugin.class);  // screen on, system bar colours, full screen (see SBDevicePlugin)
        super.onCreate(savedInstanceState);
        fitSystemBars();
        handleBack();
    }

    /**
     * The same layout on every Android version: the app draws edge to edge (Android 15 and later
     * insist on it), and the WebView's container is padded by the status bar, navigation bar,
     * camera cutout and on-screen keyboard. So nothing hides under a bar, and the page shrinks
     * above the keyboard (what adjustResize used to do) — the page sees it as a smaller window.
     */
    private void fitSystemBars() {
        Window w = getWindow();
        WindowCompat.setDecorFitsSystemWindows(w, false);
        if (Build.VERSION.SDK_INT < 35) {
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
        View host = (View) bridge.getWebView().getParent();
        host.setBackgroundColor(Color.parseColor("#0f1217"));   // until the page says which theme it uses (SBDevice.bars)
        ViewCompat.setOnApplyWindowInsetsListener(host, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
    }

    /**
     * Back closes what is on top first (a menu, a dialog, a presentation), then steps back through
     * the app's pages; on the projects home it sends the app to the background instead of closing
     * it, so nothing reloads when you come back. The page decides (window.SBBack, js/native.js).
     */
    private void handleBack() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) { moveTaskToBack(true); return; }
                bridge.getWebView().evaluateJavascript(
                        "(function(){try{return !!(window.SBBack&&window.SBBack());}catch(e){return false;}})()",
                        v -> { if (!"true".equals(v)) moveTaskToBack(true); });
            }
        });
    }
}
