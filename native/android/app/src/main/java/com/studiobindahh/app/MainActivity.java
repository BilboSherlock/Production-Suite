package com.studiobindahh.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SBPrintPlugin.class);   // printing (see SBPrintPlugin)
        registerPlugin(SBUpdatePlugin.class);  // updates (see SBUpdatePlugin)
        super.onCreate(savedInstanceState);
    }
}
