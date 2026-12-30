package com.pingback.finder;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaPlayer;
import android.media.MediaRecorder;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.ArrayList;
import java.util.List;

/**
 * Native Android foreground service providing:
 *  - 100% offline, screen-off clap detection (zero audio uploaded or saved)
 *  - Native ALARM-stream default ringtone / notification playback
 *  - Full-strength USAGE_ALARM vibration bypassing Silent/DND/background throttling
 *  - Rear camera LED torch patterns (strobe, double, steady, SOS)
 *  - Screen-off Charger Unplug Alarm & Motion / Anti-Pickpocket Alarm
 */
public class PingBackForegroundService extends Service implements SensorEventListener {
    public static final String ACTION_START = "com.pingback.finder.START_GUARD";
    public static final String ACTION_STOP_SERVICE = "com.pingback.finder.STOP_GUARD";
    public static final String ACTION_STOP_MIC = "com.pingback.finder.STOP_MIC";
    public static final String ACTION_TRIGGER_TEST = "com.pingback.finder.TRIGGER_TEST";
    public static final String ACTION_TRIGGER_SOS = "com.pingback.finder.TRIGGER_SOS";
    public static final String ACTION_STOP_ALERT = "com.pingback.finder.STOP_ALERT";
    public static final String ACTION_UPDATE_SECURITY = "com.pingback.finder.UPDATE_SECURITY";

    public static final String EXTRA_SENSITIVITY = "sensitivity";
    public static final String EXTRA_CLAP_COUNT = "clapCount";
    public static final String EXTRA_CLAP_WINDOW_MS = "clapWindowMs";
    public static final String EXTRA_VIBRATION_ENABLED = "vibrationEnabled";
    public static final String EXTRA_VIBRATION_PATTERN = "vibrationPattern";
    public static final String EXTRA_FLASH_ENABLED = "flashEnabled";
    public static final String EXTRA_FLASH_CADENCE = "flashCadence";
    public static final String EXTRA_ALERT_MODE = "alertMode";
    public static final String EXTRA_AUTO_STOP_SEC = "autoStopSeconds";
    public static final String EXTRA_VOLUME = "volume";
    public static final String EXTRA_CHARGER_ALARM = "chargerAlarmEnabled";
    public static final String EXTRA_MOTION_ALARM = "motionAlarmEnabled";
    public static final String EXTRA_MOTION_SENSITIVITY = "motionSensitivity";
    public static final String EXTRA_COLLISION_ALARM = "collisionAlarmEnabled";
    public static final String EXTRA_COLLISION_SENSITIVITY = "collisionSensitivity";

    public static final String PREFS_NAME = "pingback_guard_prefs";
    private static final String KEY_BOOT_AUTO_START = "bootAutoStartEnabled";
    private static final String KEY_GUARD_WAS_RUNNING = "guardWasRunning";

    private static final String CHANNEL_GUARD = "pingback_guard_channel";
    private static final String CHANNEL_ALERT = "pingback_alert_channel";
    private static final int NOTIF_GUARD_ID = 4101;
    private static final int NOTIF_ALERT_ID = 4102;
    private static final int NOTIF_REARM_ID = 4103;

    public static volatile boolean isRunning = false;
    public static volatile boolean isAlertActive = false;

    private volatile boolean listeningLoopActive = false;
    private volatile boolean alertMuted = false;

    private int sensitivity = 62;
    private int requiredClaps = 2;
    private int clapWindowMs = 1500;
    private boolean vibrationEnabled = true;
    private String vibrationPattern = "pulse";
    private boolean flashEnabled = true;
    private String flashCadence = "strobe";
    private String alertMode = "ringtone";
    private int autoStopSeconds = 30;
    private int volumePercent = 90;

    // Anti-theft security guards
    private boolean chargerAlarmEnabled = false;
    private boolean motionAlarmEnabled = false;
    private int motionSensitivity = 60;
    private boolean collisionAlarmEnabled = false;
    private int collisionSensitivity = 55;
    private boolean powerReceiverRegistered = false;
    private boolean accelRegistered = false;
    private long motionArmTimeMs = 0L;
    private long collisionCooldownUntilMs = 0L;
    private float lastGravX = 0f;
    private float lastGravY = 0f;
    private float lastGravZ = 0f;
    private boolean hasAccelBaseline = false;

    private final Object audioLock = new Object();
    private Thread audioThread;
    private AudioRecord audioRecord;
    private PowerManager.WakeLock cpuWakeLock;
    private PowerManager.WakeLock screenWakeLock;

    private MediaPlayer mediaPlayer;
    private SensorManager sensorManager;
    private Sensor accelerometer;
    private CameraManager cameraManager;
    private String torchCameraId;
    private boolean torchPhase = false;
    private int sosIndex = 0;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable flashRunnable;
    private Runnable autoStopRunnable;
    private Runnable unmuteRunnable;

    private final BroadcastReceiver powerReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            if (Intent.ACTION_POWER_DISCONNECTED.equals(intent.getAction()) && chargerAlarmEnabled && !isAlertActive) {
                mainHandler.post(() -> triggerAlertInternal("Charger unplugged! Anti-theft alarm active.", false));
            }
        }
    };

    public static long[] getPatternTimings(String patternId) {
        if ("sos".equals(patternId)) {
            return new long[]{0, 180, 100, 180, 100, 180, 250, 500, 150, 500, 150, 500, 350};
        }
        if ("heartbeat".equals(patternId)) {
            return new long[]{0, 200, 110, 380, 480};
        }
        if ("buzz".equals(patternId)) {
            return new long[]{0, 260, 140, 260, 640};
        }
        return new long[]{0, 550, 200, 550, 200};
    }

    public static int[] getPatternAmplitudes(long[] timings) {
        int[] amps = new int[timings.length];
        for (int i = 0; i < timings.length; i++) {
            // Index 0 is initial delay (0), odd indices vibrate at MAX strength (255), even indices pause (0)
            amps[i] = (i % 2 == 1) ? 255 : 0;
        }
        return amps;
    }

    public static boolean vibrateWithAlarmAttributes(Context ctx, String patternId, boolean repeat) {
        try {
            Vibrator vib;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vib = (vm != null) ? vm.getDefaultVibrator() : null;
            } else {
                vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vib == null || !vib.hasVibrator()) return false;

            long[] timings = getPatternTimings(patternId);
            int repeatIdx = repeat ? 0 : -1;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect effect;
                if (vib.hasAmplitudeControl()) {
                    effect = VibrationEffect.createWaveform(timings, getPatternAmplitudes(timings), repeatIdx);
                } else {
                    effect = VibrationEffect.createWaveform(timings, repeatIdx);
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    VibrationAttributes attrs = new VibrationAttributes.Builder()
                        .setUsage(VibrationAttributes.USAGE_ALARM)
                        .build();
                    vib.vibrate(effect, attrs);
                } else {
                    AudioAttributes audioAttrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                    vib.vibrate(effect, audioAttrs);
                }
            } else {
                vib.vibrate(timings, repeatIdx);
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void cancelVibration(Context ctx) {
        try {
            Vibrator vib;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vib = (vm != null) ? vm.getDefaultVibrator() : null;
            } else {
                vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vib != null) vib.cancel();
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannels();
        cameraManager = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        }
        findTorchCamera();
    }

    private void findTorchCamera() {
        if (cameraManager == null) return;
        try {
            for (String id : cameraManager.getCameraIdList()) {
                CameraCharacteristics chars = cameraManager.getCameraCharacteristics(id);
                Boolean hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer lensFacing = chars.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(hasFlash) &&
                    lensFacing != null && lensFacing == CameraCharacteristics.LENS_FACING_BACK) {
                    torchCameraId = id;
                    return;
                }
            }
        } catch (Exception ignored) {
            torchCameraId = null;
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel guardChannel = new NotificationChannel(
            CHANNEL_GUARD,
            "Screen-Off Security & Clap Guard",
            NotificationManager.IMPORTANCE_LOW
        );
        guardChannel.setDescription("Keeps offline clap & anti-theft guards active while your screen is off.");
        guardChannel.setSound(null, null);
        guardChannel.enableVibration(false);
        nm.createNotificationChannel(guardChannel);

        NotificationChannel alertChannel = new NotificationChannel(
            CHANNEL_ALERT,
            "Lost Phone & Security Alarm",
            NotificationManager.IMPORTANCE_HIGH
        );
        alertChannel.setDescription("High-priority ringing & vibrating alarm when triggered.");
        alertChannel.setBypassDnd(true);
        alertChannel.enableVibration(true);
        alertChannel.setVibrationPattern(getPatternTimings("pulse"));
        alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alertChannel);
    }

    private void updateSecurityReceivers() {
        // Charger unplug BroadcastReceiver
        if (chargerAlarmEnabled && !powerReceiverRegistered) {
            try {
                IntentFilter filter = new IntentFilter(Intent.ACTION_POWER_DISCONNECTED);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    registerReceiver(powerReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
                } else {
                    registerReceiver(powerReceiver, filter);
                }
                powerReceiverRegistered = true;
            } catch (Exception ignored) {}
        } else if (!chargerAlarmEnabled && powerReceiverRegistered) {
            try {
                unregisterReceiver(powerReceiver);
            } catch (Exception ignored) {}
            powerReceiverRegistered = false;
        }

        // Accelerometer anti-pickpocket motion & car collision guards
        boolean needsAccel = motionAlarmEnabled || collisionAlarmEnabled;
        if (needsAccel && accelerometer != null && sensorManager != null && !accelRegistered) {
            hasAccelBaseline = false;
            motionArmTimeMs = System.currentTimeMillis() + 3000L; // 3s grace to place phone down
            collisionCooldownUntilMs = System.currentTimeMillis() + 2000L;
            sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_NORMAL);
            accelRegistered = true;
        } else if ((!needsAccel || sensorManager == null) && accelRegistered) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {}
            accelRegistered = false;
            hasAccelBaseline = false;
        }

        refreshGuardNotificationIfActive();
    }

    private void refreshGuardNotificationIfActive() {
        if (!isRunning && !listeningLoopActive && !chargerAlarmEnabled && !motionAlarmEnabled && !collisionAlarmEnabled) {
            return;
        }
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(NOTIF_GUARD_ID, buildGuardNotification());
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if ((!motionAlarmEnabled && !collisionAlarmEnabled) || isAlertActive || event == null || event.values.length < 3) return;
        long now = System.currentTimeMillis();

        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];

        // High-G car collision impact detection (independent of baseline)
        if (collisionAlarmEnabled && now >= collisionCooldownUntilMs) {
            float mag = (float) Math.sqrt(x * x + y * y + z * z);
            // 1% => ~46 m/s^2 (~4.7G hard crash), 55% => ~31.7 m/s^2, 100% => ~20 m/s^2
            float crashThreshold = 46f - (collisionSensitivity / 100f) * 26f;
            if (mag > crashThreshold) {
                collisionCooldownUntilMs = now + 10000L;
                mainHandler.post(() ->
                    triggerAlertInternal("Car collision impact detected — SOS siren & beacon active.", true)
                );
                return;
            }
        }

        if (!motionAlarmEnabled || now < motionArmTimeMs) return;

        if (!hasAccelBaseline) {
            lastGravX = x;
            lastGravY = y;
            lastGravZ = z;
            hasAccelBaseline = true;
            return;
        }

        float dx = Math.abs(x - lastGravX);
        float dy = Math.abs(y - lastGravY);
        float dz = Math.abs(z - lastGravZ);
        float delta = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);

        // Smooth baseline slowly
        lastGravX = lastGravX * 0.85f + x * 0.15f;
        lastGravY = lastGravY * 0.85f + y * 0.15f;
        lastGravZ = lastGravZ * 0.85f + z * 0.15f;

        // Higher sensitivity => lower delta threshold (1.2 m/s^2 at 100%, 4.8 m/s^2 at 1%)
        float threshold = 4.8f - (motionSensitivity / 100f) * 3.6f;
        if (delta > threshold) {
            mainHandler.post(() -> triggerAlertInternal("Motion detected! Anti-theft alarm active.", false));
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            boolean hasConfigExtras = ACTION_START.equals(action)
                || ACTION_UPDATE_SECURITY.equals(action)
                || ACTION_TRIGGER_TEST.equals(action)
                || ACTION_TRIGGER_SOS.equals(action);
            if (hasConfigExtras) {
                applyConfigFromIntent(intent);
            }
            if (ACTION_START.equals(action) || ACTION_UPDATE_SECURITY.equals(action)) {
                saveConfigToPrefs();
            }

            if (ACTION_STOP_SERVICE.equals(action)) {
                chargerAlarmEnabled = false;
                motionAlarmEnabled = false;
                collisionAlarmEnabled = false;
                setGuardWasRunning(this, false);
                saveConfigToPrefs();
                stopAlertInternal();
                stopClapLoop();
                isRunning = false;
                updateSecurityReceivers();
                releaseCpuWakeLock();
                stopForegroundCompat();
                stopSelf();
                return START_NOT_STICKY;
            }

            if (ACTION_STOP_MIC.equals(action)) {
                setGuardWasRunning(this, false);
                stopClapLoop();
                isRunning = false;
                if (!chargerAlarmEnabled && !motionAlarmEnabled && !collisionAlarmEnabled && !isAlertActive) {
                    updateSecurityReceivers();
                    releaseCpuWakeLock();
                    stopForegroundCompat();
                    stopSelf();
                    return START_NOT_STICKY;
                }
                ensureForegroundStarted(false);
                updateSecurityReceivers();
                return START_STICKY;
            }

            if (ACTION_STOP_ALERT.equals(action)) {
                stopAlertInternal();
                if (!listeningLoopActive && !chargerAlarmEnabled && !motionAlarmEnabled && !collisionAlarmEnabled) {
                    isRunning = false;
                    releaseCpuWakeLock();
                    stopForegroundCompat();
                    stopSelf();
                    return START_NOT_STICKY;
                }
                return START_STICKY;
            }

            if (ACTION_UPDATE_SECURITY.equals(action)) {
                updateSecurityReceivers();
                if (!listeningLoopActive && !chargerAlarmEnabled && !motionAlarmEnabled && !collisionAlarmEnabled && !isAlertActive) {
                    isRunning = false;
                    releaseCpuWakeLock();
                    stopForegroundCompat();
                    stopSelf();
                    return START_NOT_STICKY;
                }
                ensureForegroundStarted(listeningLoopActive);
                acquireCpuWakeLock();
                return START_STICKY;
            }

            if (ACTION_TRIGGER_TEST.equals(action)) {
                if (!ensureForegroundStarted(listeningLoopActive)) {
                    stopSelf();
                    return START_NOT_STICKY;
                }
                triggerAlertInternal("Manual test alert", false);
                return START_STICKY;
            }

            if (ACTION_TRIGGER_SOS.equals(action)) {
                if (!ensureForegroundStarted(listeningLoopActive)) {
                    stopSelf();
                    return START_NOT_STICKY;
                }
                stopAlertInternal();
                triggerAlertInternal("SOS Emergency Beacon Active", true);
                return START_STICKY;
            }
        } else {
            // Sticky restart after OS reclaimed process — restore user's saved guard config
            loadConfigFromPrefs();
            if (!wasMicGuardRunning(this)) {
                updateSecurityReceivers();
                if (!chargerAlarmEnabled && !motionAlarmEnabled && !collisionAlarmEnabled) {
                    stopSelf();
                    return START_NOT_STICKY;
                }
                ensureForegroundStarted(false);
                acquireCpuWakeLock();
                return START_STICKY;
            }
        }

        boolean started = ensureForegroundStarted(true);
        if (!started) {
            isRunning = false;
            stopSelf();
            return START_NOT_STICKY;
        }

        setGuardWasRunning(this, true);
        acquireCpuWakeLock();
        updateSecurityReceivers();
        isRunning = true;
        startClapLoop();
        return START_STICKY;
    }

    private void stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
    }

    private void applyConfigFromIntent(Intent intent) {
        if (intent.hasExtra(EXTRA_SENSITIVITY)) {
            sensitivity = Math.max(1, Math.min(100, intent.getIntExtra(EXTRA_SENSITIVITY, sensitivity)));
        }
        if (intent.hasExtra(EXTRA_CLAP_COUNT)) {
            requiredClaps = Math.max(1, Math.min(3, intent.getIntExtra(EXTRA_CLAP_COUNT, requiredClaps)));
        }
        if (intent.hasExtra(EXTRA_CLAP_WINDOW_MS)) {
            clapWindowMs = Math.max(800, Math.min(3000, intent.getIntExtra(EXTRA_CLAP_WINDOW_MS, clapWindowMs)));
        }
        if (intent.hasExtra(EXTRA_VIBRATION_ENABLED)) {
            vibrationEnabled = intent.getBooleanExtra(EXTRA_VIBRATION_ENABLED, vibrationEnabled);
        }
        if (intent.hasExtra(EXTRA_VIBRATION_PATTERN)) {
            String vp = intent.getStringExtra(EXTRA_VIBRATION_PATTERN);
            if (vp != null) vibrationPattern = vp;
        }
        if (intent.hasExtra(EXTRA_FLASH_ENABLED)) {
            flashEnabled = intent.getBooleanExtra(EXTRA_FLASH_ENABLED, flashEnabled);
        }
        if (intent.hasExtra(EXTRA_FLASH_CADENCE)) {
            String cadence = intent.getStringExtra(EXTRA_FLASH_CADENCE);
            if (cadence != null) flashCadence = cadence;
        }
        if (intent.hasExtra(EXTRA_ALERT_MODE)) {
            String mode = intent.getStringExtra(EXTRA_ALERT_MODE);
            if (mode != null) alertMode = mode;
        }
        if (intent.hasExtra(EXTRA_AUTO_STOP_SEC)) {
            autoStopSeconds = Math.max(0, intent.getIntExtra(EXTRA_AUTO_STOP_SEC, autoStopSeconds));
        }
        if (intent.hasExtra(EXTRA_VOLUME)) {
            volumePercent = Math.max(10, Math.min(100, intent.getIntExtra(EXTRA_VOLUME, volumePercent)));
        }
        if (intent.hasExtra(EXTRA_CHARGER_ALARM)) {
            chargerAlarmEnabled = intent.getBooleanExtra(EXTRA_CHARGER_ALARM, chargerAlarmEnabled);
        }
        if (intent.hasExtra(EXTRA_MOTION_ALARM)) {
            motionAlarmEnabled = intent.getBooleanExtra(EXTRA_MOTION_ALARM, motionAlarmEnabled);
        }
        if (intent.hasExtra(EXTRA_MOTION_SENSITIVITY)) {
            motionSensitivity = Math.max(1, Math.min(100, intent.getIntExtra(EXTRA_MOTION_SENSITIVITY, motionSensitivity)));
        }
        if (intent.hasExtra(EXTRA_COLLISION_ALARM)) {
            collisionAlarmEnabled = intent.getBooleanExtra(EXTRA_COLLISION_ALARM, collisionAlarmEnabled);
        }
        if (intent.hasExtra(EXTRA_COLLISION_SENSITIVITY)) {
            collisionSensitivity = Math.max(1, Math.min(100, intent.getIntExtra(EXTRA_COLLISION_SENSITIVITY, collisionSensitivity)));
        }
    }

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED;
    }

    private boolean ensureForegroundStarted(boolean requireMicType) {
        Notification notification = buildGuardNotification();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                if (requireMicType) {
                    if (!hasMicPermission()) return false;
                    startForeground(
                        NOTIF_GUARD_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                            | ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                } else {
                    startForeground(
                        NOTIF_GUARD_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                }
            } else {
                startForeground(NOTIF_GUARD_ID, notification);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private Notification buildGuardNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            this, 0, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, StopAlertReceiver.class);
        stopIntent.setAction(ACTION_STOP_SERVICE);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            this, 1, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        StringBuilder parts = new StringBuilder();
        if (listeningLoopActive || isRunning) parts.append("Clap guard");
        if (chargerAlarmEnabled) {
            if (parts.length() > 0) parts.append(" · ");
            parts.append("Charger alarm");
        }
        if (motionAlarmEnabled) {
            if (parts.length() > 0) parts.append(" · ");
            parts.append("Motion alarm");
        }
        if (collisionAlarmEnabled) {
            if (parts.length() > 0) parts.append(" · ");
            parts.append("Collision SOS");
        }
        if (parts.length() == 0) parts.append("Alert active");

        return new NotificationCompat.Builder(this, CHANNEL_GUARD)
            .setContentTitle("PingBack Security Guard")
            .setContentText(parts.toString() + " · Zero audio uploaded")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPending)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Turn Off", stopPending)
            .build();
    }

    private void acquireCpuWakeLock() {
        if (cpuWakeLock != null && cpuWakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        cpuWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PingBack::ScreenOffGuardLock");
        cpuWakeLock.setReferenceCounted(false);
        cpuWakeLock.acquire();
    }

    private void releaseCpuWakeLock() {
        try {
            if (cpuWakeLock != null && cpuWakeLock.isHeld()) {
                cpuWakeLock.release();
            }
        } catch (Exception ignored) {}
        cpuWakeLock = null;
    }

    @SuppressWarnings("deprecation")
    private void wakeScreenBriefly() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            if (screenWakeLock != null && screenWakeLock.isHeld()) {
                screenWakeLock.release();
            }
            screenWakeLock = pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                "PingBack::AlertWake"
            );
            screenWakeLock.acquire(12_000L);
        } catch (Exception ignored) {}
    }

    private void startClapLoop() {
        if (listeningLoopActive) return;
        if (!hasMicPermission()) return;

        listeningLoopActive = true;
        audioThread = new Thread(this::runAudioClapLoop, "PingBack-ClapDSP");
        audioThread.setPriority(Thread.NORM_PRIORITY);
        audioThread.start();
    }

    private void stopClapLoop() {
        listeningLoopActive = false;
        AudioRecord toRelease;
        synchronized (audioLock) {
            toRelease = audioRecord;
            audioRecord = null;
        }
        if (toRelease != null) {
            try { toRelease.stop(); } catch (Exception ignored) {}
            try { toRelease.release(); } catch (Exception ignored) {}
        }
        if (audioThread != null) {
            audioThread.interrupt();
            audioThread = null;
        }
    }

    private void runAudioClapLoop() {
        final int sampleRate = 16000;
        final int minBuf = AudioRecord.getMinBufferSize(
            sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        );
        if (minBuf <= 0) {
            listeningLoopActive = false;
            return;
        }

        final int bufferSize = Math.max(minBuf, 1024);
        final short[] pcm = new short[512];
        final AudioRecord recorder;

        try {
            recorder = new AudioRecord(
                MediaRecorder.AudioSource.MIC,
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                bufferSize
            );
            if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                try { recorder.release(); } catch (Exception ignored) {}
                listeningLoopActive = false;
                return;
            }
            synchronized (audioLock) {
                if (!listeningLoopActive) {
                    try { recorder.release(); } catch (Exception ignored) {}
                    return;
                }
                audioRecord = recorder;
            }
            recorder.startRecording();
        } catch (Exception e) {
            synchronized (audioLock) {
                audioRecord = null;
            }
            listeningLoopActive = false;
            return;
        }

        double ambientFloor = 0.04;
        long lastClapMs = 0L;
        int consecutiveErrors = 0;
        List<Long> clapTimes = new ArrayList<>();

        while (listeningLoopActive && !Thread.currentThread().isInterrupted()) {
            int read;
            try {
                read = recorder.read(pcm, 0, pcm.length);
            } catch (Exception e) {
                break;
            }
            if (read < 0) {
                consecutiveErrors += 1;
                if (consecutiveErrors >= 5) {
                    break;
                }
                try { Thread.sleep(50L); } catch (InterruptedException ie) { break; }
                continue;
            }
            if (read == 0) {
                try { Thread.sleep(25L); } catch (InterruptedException ie) { break; }
                continue;
            }
            consecutiveErrors = 0;

            double sumSq = 0.0;
            double peak = 0.0;
            double diffSum = 0.0;
            for (int i = 0; i < read; i++) {
                double s = pcm[i] / 32768.0;
                double abs = Math.abs(s);
                if (abs > peak) peak = abs;
                sumSq += s * s;
                if (i > 0) {
                    diffSum += Math.abs(s - (pcm[i - 1] / 32768.0));
                }
            }
            double rms = Math.sqrt(sumSq / read);
            double highFreqProxy = diffSum / Math.max(1, read - 1);
            double threshold = 0.72 - (sensitivity / 100.0) * 0.58;

            if (rms < threshold * 0.7) {
                ambientFloor = ambientFloor * 0.96 + rms * 0.04;
            }

            long now = System.currentTimeMillis();
            final long win = clapWindowMs;
            clapTimes.removeIf(t -> (now - t) > win);

            if (!alertMuted && !isAlertActive && (now - lastClapMs) > 240) {
                double crest = peak / Math.max(0.015, rms);
                double effectiveThreshold = Math.max(threshold, ambientFloor * 2.4 + 0.06);
                boolean isClap = peak >= effectiveThreshold && crest >= 2.2 && highFreqProxy >= 0.035;

                if (isClap) {
                    lastClapMs = now;
                    clapTimes.add(now);
                    if (clapTimes.size() >= requiredClaps) {
                        final int count = clapTimes.size();
                        clapTimes.clear();
                        mainHandler.post(() -> triggerAlertInternal(
                            "Detected " + count + (count == 1 ? " clap" : " claps") + " (screen off)",
                            false
                        ));
                    }
                }
            }
        }

        boolean shouldRelease = false;
        synchronized (audioLock) {
            if (audioRecord == recorder) {
                audioRecord = null;
                shouldRelease = true;
            }
        }
        if (shouldRelease) {
            try { recorder.stop(); } catch (Exception ignored) {}
            try { recorder.release(); } catch (Exception ignored) {}
        }
        listeningLoopActive = false;
    }

    private void triggerAlertInternal(String reason, boolean forceSos) {
        if (isAlertActive) return;
        isAlertActive = true;
        alertMuted = true;

        final boolean useVib = forceSos || vibrationEnabled;
        final String useVibPattern = forceSos ? "sos" : vibrationPattern;
        final boolean useFlash = forceSos || flashEnabled;
        final String useFlashCadence = forceSos ? "sos" : flashCadence;
        final String useAlertMode = forceSos ? "ringtone" : alertMode;
        final int useVolume = forceSos ? 100 : volumePercent;
        final int useAutoStop = forceSos ? 0 : autoStopSeconds;

        wakeScreenBriefly();
        postAlertNotification(reason);
        startNativeRingtone(useAlertMode, useVolume);
        if (useVib) vibrateWithAlarmAttributes(this, useVibPattern, true);
        if (useFlash) startNativeTorch(useFlashCadence);

        if (autoStopRunnable != null) {
            mainHandler.removeCallbacks(autoStopRunnable);
            autoStopRunnable = null;
        }
        if (useAutoStop > 0) {
            autoStopRunnable = this::stopAlertInternal;
            mainHandler.postDelayed(autoStopRunnable, useAutoStop * 1000L);
        }
    }

    private void postAlertNotification(String reason) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent fullScreenPending = PendingIntent.getActivity(
            this, 10, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, StopAlertReceiver.class);
        stopIntent.setAction(ACTION_STOP_ALERT);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            this, 11, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ALERT)
            .setContentTitle("PingBack Security Alert")
            .setContentText(reason)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreenPending, true)
            .setContentIntent(fullScreenPending)
            .addAction(android.R.drawable.ic_media_pause, "Stop Alert", stopPending)
            .build();

        nm.notify(NOTIF_ALERT_ID, notif);
    }

    private void startNativeRingtone(String mode, int volPercent) {
        stopNativeRingtone();
        int primaryType = "notification".equals(mode)
            ? RingtoneManager.TYPE_NOTIFICATION
            : RingtoneManager.TYPE_RINGTONE;
        int[] fallbackTypes = new int[]{
            primaryType,
            RingtoneManager.TYPE_ALARM,
            RingtoneManager.TYPE_NOTIFICATION
        };
        float vol = Math.max(0.1f, Math.min(1.0f, volPercent / 100.0f));
        for (int uriType : fallbackTypes) {
            try {
                Uri toneUri = RingtoneManager.getDefaultUri(uriType);
                if (toneUri == null) continue;

                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                mp.setDataSource(this, toneUri);
                mp.setLooping(true);
                mp.setVolume(vol, vol);
                mp.prepare();
                mp.start();
                mediaPlayer = mp;
                return;
            } catch (Exception ignored) {
                stopNativeRingtone();
            }
        }
    }

    private void stopNativeRingtone() {
        if (mediaPlayer != null) {
            try { mediaPlayer.stop(); } catch (Exception ignored) {}
            try { mediaPlayer.release(); } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void startNativeTorch(String cadence) {
        stopNativeTorch();
        if (cameraManager == null || torchCameraId == null) return;
        if ("steady".equals(cadence)) {
            setTorch(true);
            return;
        }
        if ("sos".equals(cadence)) {
            final long[] sosDurations = {
                180, 140, 180, 140, 180, 320,
                500, 160, 500, 160, 500, 320,
                180, 140, 180, 140, 180, 800
            };
            sosIndex = 0;
            flashRunnable = new Runnable() {
                @Override
                public void run() {
                    if (!isAlertActive) return;
                    boolean on = (sosIndex % 2 == 0);
                    setTorch(on);
                    long delay = sosDurations[sosIndex];
                    sosIndex = (sosIndex + 1) % sosDurations.length;
                    mainHandler.postDelayed(this, delay);
                }
            };
            mainHandler.post(flashRunnable);
            return;
        }
        torchPhase = true;
        final long intervalMs = "double".equals(cadence) ? 350L : 210L;
        flashRunnable = new Runnable() {
            @Override
            public void run() {
                if (!isAlertActive) return;
                setTorch(torchPhase);
                torchPhase = !torchPhase;
                mainHandler.postDelayed(this, intervalMs);
            }
        };
        mainHandler.post(flashRunnable);
    }

    private void setTorch(boolean on) {
        if (cameraManager == null || torchCameraId == null) return;
        try {
            cameraManager.setTorchMode(torchCameraId, on);
        } catch (Exception ignored) {}
    }

    private void stopNativeTorch() {
        if (flashRunnable != null) {
            mainHandler.removeCallbacks(flashRunnable);
            flashRunnable = null;
        }
        setTorch(false);
    }

    private void stopAlertInternal() {
        if (autoStopRunnable != null) {
            mainHandler.removeCallbacks(autoStopRunnable);
            autoStopRunnable = null;
        }
        stopNativeRingtone();
        cancelVibration(this);
        stopNativeTorch();

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF_ALERT_ID);

        isAlertActive = false;

        if (unmuteRunnable != null) {
            mainHandler.removeCallbacks(unmuteRunnable);
        }
        unmuteRunnable = () -> alertMuted = false;
        mainHandler.postDelayed(unmuteRunnable, 900L);
    }

    public static boolean isDeviceCharging(Context ctx) {
        try {
            IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = ctx.registerReceiver(null, ifilter);
            if (batteryStatus == null) return false;
            int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            return status == BatteryManager.BATTERY_STATUS_CHARGING
                || status == BatteryManager.BATTERY_STATUS_FULL;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static int getBatteryLevelPercent(Context ctx) {
        try {
            IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = ctx.registerReceiver(null, ifilter);
            if (batteryStatus == null) return -1;
            int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
            if (level < 0 || scale <= 0) return -1;
            return Math.round((level * 100f) / scale);
        } catch (Exception ignored) {
            return -1;
        }
    }

    private void saveConfigToPrefs() {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                .putInt(EXTRA_SENSITIVITY, sensitivity)
                .putInt(EXTRA_CLAP_COUNT, requiredClaps)
                .putInt(EXTRA_CLAP_WINDOW_MS, clapWindowMs)
                .putBoolean(EXTRA_VIBRATION_ENABLED, vibrationEnabled)
                .putString(EXTRA_VIBRATION_PATTERN, vibrationPattern)
                .putBoolean(EXTRA_FLASH_ENABLED, flashEnabled)
                .putString(EXTRA_FLASH_CADENCE, flashCadence)
                .putString(EXTRA_ALERT_MODE, alertMode)
                .putInt(EXTRA_AUTO_STOP_SEC, autoStopSeconds)
                .putInt(EXTRA_VOLUME, volumePercent)
                .putBoolean(EXTRA_CHARGER_ALARM, chargerAlarmEnabled)
                .putBoolean(EXTRA_MOTION_ALARM, motionAlarmEnabled)
                .putInt(EXTRA_MOTION_SENSITIVITY, motionSensitivity)
                .putBoolean(EXTRA_COLLISION_ALARM, collisionAlarmEnabled)
                .putInt(EXTRA_COLLISION_SENSITIVITY, collisionSensitivity)
                .apply();
        } catch (Exception ignored) {}
    }

    private void loadConfigFromPrefs() {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            sensitivity = prefs.getInt(EXTRA_SENSITIVITY, sensitivity);
            requiredClaps = prefs.getInt(EXTRA_CLAP_COUNT, requiredClaps);
            clapWindowMs = prefs.getInt(EXTRA_CLAP_WINDOW_MS, clapWindowMs);
            vibrationEnabled = prefs.getBoolean(EXTRA_VIBRATION_ENABLED, vibrationEnabled);
            String vp = prefs.getString(EXTRA_VIBRATION_PATTERN, vibrationPattern);
            if (vp != null) vibrationPattern = vp;
            flashEnabled = prefs.getBoolean(EXTRA_FLASH_ENABLED, flashEnabled);
            String fc = prefs.getString(EXTRA_FLASH_CADENCE, flashCadence);
            if (fc != null) flashCadence = fc;
            String mode = prefs.getString(EXTRA_ALERT_MODE, alertMode);
            if (mode != null) alertMode = mode;
            autoStopSeconds = prefs.getInt(EXTRA_AUTO_STOP_SEC, autoStopSeconds);
            volumePercent = prefs.getInt(EXTRA_VOLUME, volumePercent);
            chargerAlarmEnabled = prefs.getBoolean(EXTRA_CHARGER_ALARM, chargerAlarmEnabled);
            motionAlarmEnabled = prefs.getBoolean(EXTRA_MOTION_ALARM, motionAlarmEnabled);
            motionSensitivity = prefs.getInt(EXTRA_MOTION_SENSITIVITY, motionSensitivity);
            collisionAlarmEnabled = prefs.getBoolean(EXTRA_COLLISION_ALARM, collisionAlarmEnabled);
            collisionSensitivity = prefs.getInt(EXTRA_COLLISION_SENSITIVITY, collisionSensitivity);
        } catch (Exception ignored) {}
    }

    public static void setGuardWasRunning(Context ctx, boolean running) {
        try {
            ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_GUARD_WAS_RUNNING, running)
                .apply();
        } catch (Exception ignored) {}
    }

    public static boolean isBootAutoStartEnabled(Context ctx) {
        try {
            return ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_BOOT_AUTO_START, true);
        } catch (Exception ignored) {
            return true;
        }
    }

    public static void setBootAutoStartEnabled(Context ctx, boolean enabled) {
        try {
            ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_BOOT_AUTO_START, enabled)
                .apply();
        } catch (Exception ignored) {}
    }

    public static boolean wasMicGuardRunning(Context ctx) {
        try {
            return ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_GUARD_WAS_RUNNING, false);
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean wereSecurityGuardsEnabled(Context ctx) {
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            return prefs.getBoolean(EXTRA_CHARGER_ALARM, false)
                || prefs.getBoolean(EXTRA_MOTION_ALARM, false)
                || prefs.getBoolean(EXTRA_COLLISION_ALARM, false);
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean shouldRestoreAfterBoot(Context ctx) {
        return wasMicGuardRunning(ctx) || wereSecurityGuardsEnabled(ctx);
    }

    public static Intent buildRestoreIntent(Context ctx, boolean includeMic) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Intent intent = new Intent(ctx, PingBackForegroundService.class);
        intent.setAction(includeMic ? ACTION_START : ACTION_UPDATE_SECURITY);
        intent.putExtra(EXTRA_SENSITIVITY, prefs.getInt(EXTRA_SENSITIVITY, 62));
        intent.putExtra(EXTRA_CLAP_COUNT, prefs.getInt(EXTRA_CLAP_COUNT, 2));
        intent.putExtra(EXTRA_CLAP_WINDOW_MS, prefs.getInt(EXTRA_CLAP_WINDOW_MS, 1500));
        intent.putExtra(EXTRA_VIBRATION_ENABLED, prefs.getBoolean(EXTRA_VIBRATION_ENABLED, true));
        intent.putExtra(EXTRA_VIBRATION_PATTERN, prefs.getString(EXTRA_VIBRATION_PATTERN, "pulse"));
        intent.putExtra(EXTRA_FLASH_ENABLED, prefs.getBoolean(EXTRA_FLASH_ENABLED, true));
        intent.putExtra(EXTRA_FLASH_CADENCE, prefs.getString(EXTRA_FLASH_CADENCE, "strobe"));
        intent.putExtra(EXTRA_ALERT_MODE, prefs.getString(EXTRA_ALERT_MODE, "ringtone"));
        intent.putExtra(EXTRA_AUTO_STOP_SEC, prefs.getInt(EXTRA_AUTO_STOP_SEC, 30));
        intent.putExtra(EXTRA_VOLUME, prefs.getInt(EXTRA_VOLUME, 90));
        intent.putExtra(EXTRA_CHARGER_ALARM, prefs.getBoolean(EXTRA_CHARGER_ALARM, false));
        intent.putExtra(EXTRA_MOTION_ALARM, prefs.getBoolean(EXTRA_MOTION_ALARM, false));
        intent.putExtra(EXTRA_MOTION_SENSITIVITY, prefs.getInt(EXTRA_MOTION_SENSITIVITY, 60));
        intent.putExtra(EXTRA_COLLISION_ALARM, prefs.getBoolean(EXTRA_COLLISION_ALARM, false));
        intent.putExtra(EXTRA_COLLISION_SENSITIVITY, prefs.getInt(EXTRA_COLLISION_SENSITIVITY, 55));
        return intent;
    }

    public static void postRearmNotification(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_GUARD,
                    "Screen-Off Security & Clap Guard",
                    NotificationManager.IMPORTANCE_LOW
                );
                nm.createNotificationChannel(ch);
            }
            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pending = PendingIntent.getActivity(
                ctx, 20, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            Notification notif = new NotificationCompat.Builder(ctx, CHANNEL_GUARD)
                .setContentTitle("Phone restarted — tap to re-arm PingBack")
                .setContentText("Tap to resume offline screen-off clap & anti-theft guards.")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(pending)
                .build();
            nm.notify(NOTIF_REARM_ID, notif);
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        chargerAlarmEnabled = false;
        motionAlarmEnabled = false;
        collisionAlarmEnabled = false;
        updateSecurityReceivers();
        stopAlertInternal();
        stopClapLoop();
        releaseCpuWakeLock();
        mainHandler.removeCallbacksAndMessages(null);
        isRunning = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
