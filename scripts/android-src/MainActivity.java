package com.pingback.finder;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PingBackPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
