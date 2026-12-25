package com.pingback.finder;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class StopAlertReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (PingBackForegroundService.ACTION_STOP_ALERT.equals(action)
            || PingBackForegroundService.ACTION_STOP_SERVICE.equals(action)) {
            if (!PingBackForegroundService.isRunning && !PingBackForegroundService.isAlertActive) {
                return;
            }
            try {
                Intent svc = new Intent(context, PingBackForegroundService.class);
                svc.setAction(action);
                context.startService(svc);
            } catch (Exception ignored) {
                // Service already stopped
            }
        }
    }
}
