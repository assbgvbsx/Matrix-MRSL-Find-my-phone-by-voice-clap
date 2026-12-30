package com.pingback.finder;

import android.app.admin.DeviceAdminReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

/**
 * Standard, user-revocable Android Device Administrator receiver.
 * Grants PingBack only the force-lock policy so you can lock your screen instantly
 * from the Security Center (never blocks uninstall secretly or reads screen contents).
 */
public class PingBackDeviceAdminReceiver extends DeviceAdminReceiver {

    public static ComponentName getComponentName(Context context) {
        return new ComponentName(context.getApplicationContext(), PingBackDeviceAdminReceiver.class);
    }

    @Override
    public void onEnabled(Context context, Intent intent) {
        super.onEnabled(context, intent);
        Toast.makeText(
            context.getApplicationContext(),
            "PingBack Device Admin active — instant Lock Screen ready.",
            Toast.LENGTH_SHORT
        ).show();
    }

    @Override
    public void onDisabled(Context context, Intent intent) {
        super.onDisabled(context, intent);
        Toast.makeText(
            context.getApplicationContext(),
            "PingBack Device Admin turned off.",
            Toast.LENGTH_SHORT
        ).show();
    }
}
