package com.pingback.finder;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "PingBackNative",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class PingBackPlugin extends Plugin {

    private boolean deviceHasVibrator(Context ctx) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                return vm != null && vm.getDefaultVibrator().hasVibrator();
            }
            Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            return v != null && v.hasVibrator();
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        boolean micGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED;
        boolean camGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED;
        boolean notifGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;

        boolean batteryUnrestricted = true;
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        if (pm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            batteryUnrestricted = pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject ret = new JSObject();
        ret.put("isNativeAndroid", true);
        ret.put("serviceRunning", PingBackForegroundService.isRunning);
        ret.put("alertActive", PingBackForegroundService.isAlertActive);
        ret.put("micGranted", micGranted);
        ret.put("cameraGranted", camGranted);
        ret.put("notificationsGranted", notifGranted);
        ret.put("batteryUnrestricted", batteryUnrestricted);
        ret.put("hasVibrator", deviceHasVibrator(ctx));
        ret.put("chargerConnected", PingBackForegroundService.isDeviceCharging(ctx));
        ret.put("batteryLevel", PingBackForegroundService.getBatteryLevelPercent(ctx));
        call.resolve(ret);
    }

    @PluginMethod
    public void vibratePattern(PluginCall call) {
        String patternId = call.getString("patternId", "pulse");
        boolean repeat = Boolean.TRUE.equals(call.getBoolean("repeat", false));
        boolean ok = PingBackForegroundService.vibrateWithAlarmAttributes(getContext(), patternId, repeat);
        JSObject ret = new JSObject();
        ret.put("vibrated", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopVibration(PluginCall call) {
        PingBackForegroundService.cancelVibration(getContext());
        call.resolve();
    }

    @PluginMethod
    public void startBackgroundGuard(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notifPermissionCallback");
            return;
        }
        launchGuardService(call);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("Microphone permission is required for screen-off clap detection.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notifPermissionCallback");
            return;
        }
        launchGuardService(call);
    }

    @PermissionCallback
    private void notifPermissionCallback(PluginCall call) {
        launchGuardService(call);
    }

    private void putCommonExtras(Intent intent, PluginCall call) {
        intent.putExtra(PingBackForegroundService.EXTRA_SENSITIVITY, call.getInt("sensitivity", 62));
        intent.putExtra(PingBackForegroundService.EXTRA_CLAP_COUNT, call.getInt("clapCount", 2));
        intent.putExtra(PingBackForegroundService.EXTRA_CLAP_WINDOW_MS, call.getInt("clapWindowMs", 1500));
        intent.putExtra(PingBackForegroundService.EXTRA_VIBRATION_ENABLED, call.getBoolean("vibrationEnabled", true));
        intent.putExtra(PingBackForegroundService.EXTRA_VIBRATION_PATTERN, call.getString("vibrationPattern", "pulse"));
        intent.putExtra(PingBackForegroundService.EXTRA_FLASH_ENABLED, call.getBoolean("flashEnabled", true));
        intent.putExtra(PingBackForegroundService.EXTRA_FLASH_CADENCE, call.getString("flashCadence", "strobe"));
        intent.putExtra(PingBackForegroundService.EXTRA_ALERT_MODE, call.getString("alertMode", "ringtone"));
        intent.putExtra(PingBackForegroundService.EXTRA_AUTO_STOP_SEC, call.getInt("autoStopSeconds", 30));
        intent.putExtra(PingBackForegroundService.EXTRA_VOLUME, call.getInt("volume", 90));
        intent.putExtra(PingBackForegroundService.EXTRA_CHARGER_ALARM, call.getBoolean("chargerAlarmEnabled", false));
        intent.putExtra(PingBackForegroundService.EXTRA_MOTION_ALARM, call.getBoolean("motionAlarmEnabled", false));
        intent.putExtra(PingBackForegroundService.EXTRA_MOTION_SENSITIVITY, call.getInt("motionSensitivity", 60));
        intent.putExtra(PingBackForegroundService.EXTRA_COLLISION_ALARM, call.getBoolean("collisionAlarmEnabled", false));
        intent.putExtra(PingBackForegroundService.EXTRA_COLLISION_SENSITIVITY, call.getInt("collisionSensitivity", 55));
    }

    private void launchGuardService(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, PingBackForegroundService.class);
        intent.setAction(PingBackForegroundService.ACTION_START);
        putCommonExtras(intent, call);
        ContextCompat.startForegroundService(ctx, intent);

        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateSecurityGuards(PluginCall call) {
        Context ctx = getContext();
        boolean chargerOn = Boolean.TRUE.equals(call.getBoolean("chargerAlarmEnabled", false));
        boolean motionOn = Boolean.TRUE.equals(call.getBoolean("motionAlarmEnabled", false));
        boolean collisionOn = Boolean.TRUE.equals(call.getBoolean("collisionAlarmEnabled", false));
        if (!chargerOn && !motionOn && !collisionOn && !PingBackForegroundService.isRunning) {
            call.resolve();
            return;
        }
        Intent intent = new Intent(ctx, PingBackForegroundService.class);
        intent.setAction(PingBackForegroundService.ACTION_UPDATE_SECURITY);
        putCommonExtras(intent, call);
        ContextCompat.startForegroundService(ctx, intent);
        call.resolve();
    }

    @PluginMethod
    public void stopBackgroundGuard(PluginCall call) {
        if (!PingBackForegroundService.isRunning && !PingBackForegroundService.isAlertActive) {
            call.resolve();
            return;
        }
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, PingBackForegroundService.class);
            intent.setAction(PingBackForegroundService.ACTION_STOP_SERVICE);
            ctx.startService(intent);
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void triggerTestAlert(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, PingBackForegroundService.class);
        intent.setAction(PingBackForegroundService.ACTION_TRIGGER_TEST);
        putCommonExtras(intent, call);
        ContextCompat.startForegroundService(ctx, intent);
        call.resolve();
    }

    @PluginMethod
    public void triggerSosAlert(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, PingBackForegroundService.class);
        intent.setAction(PingBackForegroundService.ACTION_TRIGGER_SOS);
        putCommonExtras(intent, call);
        ContextCompat.startForegroundService(ctx, intent);
        call.resolve();
    }

    @PluginMethod
    public void stopAlert(PluginCall call) {
        PingBackForegroundService.cancelVibration(getContext());
        if (!PingBackForegroundService.isAlertActive) {
            call.resolve();
            return;
        }
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, PingBackForegroundService.class);
            intent.setAction(PingBackForegroundService.ACTION_STOP_ALERT);
            ctx.startService(intent);
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void requestBatteryExemption(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                call.resolve();
            } catch (Exception err) {
                call.reject("Could not open battery settings.");
            }
        }
    }
}
