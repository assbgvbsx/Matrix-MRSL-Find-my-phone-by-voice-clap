package com.pingback.finder;

import android.Manifest;
import android.app.NotificationManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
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
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        )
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

        boolean deviceAdminActive = false;
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm != null) {
                deviceAdminActive = dpm.isAdminActive(PingBackDeviceAdminReceiver.getComponentName(ctx));
            }
        } catch (Exception ignored) {}

        boolean overlayGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
            || Settings.canDrawOverlays(ctx);

        boolean dndAccessGranted = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                dndAccessGranted = nm != null && nm.isNotificationPolicyAccessGranted();
            }
        } catch (Exception ignored) {
            dndAccessGranted = false;
        }

        boolean locationGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;

        boolean backgroundLocationGranted = locationGranted && (
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                || ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                    == PackageManager.PERMISSION_GRANTED
        );

        boolean dataUnrestricted = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm != null) {
                    int status = cm.getRestrictBackgroundStatus();
                    dataUnrestricted = (status == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_DISABLED
                        || status == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_WHITELISTED);
                }
            }
        } catch (Exception ignored) {}

        JSObject ret = new JSObject();
        ret.put("isNativeAndroid", true);
        ret.put("serviceRunning", PingBackForegroundService.isRunning);
        ret.put("alertActive", PingBackForegroundService.isAlertActive);
        ret.put("micGranted", micGranted);
        ret.put("cameraGranted", camGranted);
        ret.put("notificationsGranted", notifGranted);
        ret.put("batteryUnrestricted", batteryUnrestricted);
        ret.put("deviceAdminActive", deviceAdminActive);
        ret.put("overlayGranted", overlayGranted);
        ret.put("dndAccessGranted", dndAccessGranted);
        ret.put("locationGranted", locationGranted);
        ret.put("backgroundLocationGranted", backgroundLocationGranted);
        ret.put("dataUnrestricted", dataUnrestricted);
        ret.put("bootAutoStartEnabled", PingBackForegroundService.isBootAutoStartEnabled(ctx));
        ret.put("oemManufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "Android");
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
        boolean micOnly = Boolean.TRUE.equals(call.getBoolean("micOnly", false));
        if (!PingBackForegroundService.isRunning && !PingBackForegroundService.isAlertActive) {
            if (!micOnly) {
                PingBackForegroundService.setGuardWasRunning(getContext(), false);
            }
            call.resolve();
            return;
        }
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, PingBackForegroundService.class);
            intent.setAction(
                micOnly ? PingBackForegroundService.ACTION_STOP_MIC : PingBackForegroundService.ACTION_STOP_SERVICE
            );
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

    @PluginMethod
    public void requestDeviceAdmin(PluginCall call) {
        Context ctx = getContext();
        try {
            ComponentName adminComponent = PingBackDeviceAdminReceiver.getComponentName(ctx);
            Intent intent = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
            intent.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent);
            intent.putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Enables instant Lock Screen inside PingBack Security Center. You can turn this off anytime in Android Settings."
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            openAppDetailsInternal(call);
        }
    }

    @PluginMethod
    public void lockDeviceNow(PluginCall call) {
        Context ctx = getContext();
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
            ComponentName adminComponent = PingBackDeviceAdminReceiver.getComponentName(ctx);
            if (dpm != null && dpm.isAdminActive(adminComponent)) {
                dpm.lockNow();
                JSObject ret = new JSObject();
                ret.put("locked", true);
                call.resolve(ret);
                return;
            }
            call.reject("Activate Device Admin first to lock your screen instantly.");
        } catch (Exception e) {
            call.reject("Could not lock screen.");
        }
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            openAppDetailsInternal(call);
        }
    }

    @PluginMethod
    public void requestDndAccess(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            openAppDetailsInternal(call);
        }
    }

    @PluginMethod
    public void requestLocationPermission(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("location", call, "locationPermissionCallback");
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("location") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void openUnrestrictedDataSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                Intent intent = new Intent(
                    Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
                call.resolve();
                return;
            }
        } catch (Exception ignored) {}
        openAppDetailsInternal(call);
    }

    @PluginMethod
    public void openAppDetailsSettings(PluginCall call) {
        openAppDetailsInternal(call);
    }

    private void openAppDetailsInternal(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open Android app settings.");
        }
    }

    @PluginMethod
    public void openOemAutostartSettings(PluginCall call) {
        Context ctx = getContext();
        ComponentName[] candidates = new ComponentName[] {
            // Realme / Oppo / OnePlus (ColorOS / OxygenOS / Realme UI)
            new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
            new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
            new ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"),
            new ComponentName("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerUsageModelActivity"),
            // Xiaomi / Redmi / POCO
            new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
            // Vivo / iQOO
            new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"),
            new ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
            // Samsung Device Care
            new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"),
            // Huawei / Honor
            new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")
        };

        PackageManager pm = ctx.getPackageManager();
        for (ComponentName comp : candidates) {
            try {
                Intent intent = new Intent();
                intent.setComponent(comp);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (intent.resolveActivity(pm) != null) {
                    ctx.startActivity(intent);
                    JSObject ret = new JSObject();
                    ret.put("openedOemScreen", true);
                    call.resolve(ret);
                    return;
                }
            } catch (Exception ignored) {}
        }

        // Safe universal fallback: Android App Info screen
        openAppDetailsInternal(call);
    }

    @PluginMethod
    public void setBootAutoStartEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        PingBackForegroundService.setBootAutoStartEnabled(getContext(), enabled);
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        call.resolve(ret);
    }
}
