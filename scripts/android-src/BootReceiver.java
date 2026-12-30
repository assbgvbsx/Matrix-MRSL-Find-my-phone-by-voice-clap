package com.pingback.finder;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

/**
 * Restores PingBack's offline Screen-Off Guard after phone reboot or app update,
 * strictly only when the user explicitly left guards armed and allowed boot auto-start.
 * Gracefully falls back on Android 14+ if background mic launch is restricted by the OS.
 */
public class BootReceiver extends BroadcastReceiver {
    private static final String ACTION_QUICKBOOT_POWERON = "android.intent.action.QUICKBOOT_POWERON";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        boolean validAction = Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || ACTION_QUICKBOOT_POWERON.equals(action);
        if (!validAction) return;

        if (!PingBackForegroundService.isBootAutoStartEnabled(context)) return;
        if (!PingBackForegroundService.shouldRestoreAfterBoot(context)) return;

        boolean micWasRunning = PingBackForegroundService.wasMicGuardRunning(context);
        boolean securityWasRunning = PingBackForegroundService.wereSecurityGuardsEnabled(context);

        if (micWasRunning) {
            try {
                Intent restoreMic = PingBackForegroundService.buildRestoreIntent(context, true);
                ContextCompat.startForegroundService(context, restoreMic);
                return;
            } catch (Exception ignored) {
                // Android 14/15+ may block microphone foreground service start from BOOT_COMPLETED
            }
        }

        if (securityWasRunning) {
            try {
                Intent restoreSec = PingBackForegroundService.buildRestoreIntent(context, false);
                ContextCompat.startForegroundService(context, restoreSec);
                if (micWasRunning) {
                    PingBackForegroundService.postRearmNotification(context);
                }
                return;
            } catch (Exception ignored) {
                // Fall through to notification reminder
            }
        }

        PingBackForegroundService.postRearmNotification(context);
    }
}
