import fs from 'fs';
import path from 'path';

const root = process.cwd();
const manifestPath = path.resolve(root, 'android/app/src/main/AndroidManifest.xml');
const variablesPath = path.resolve(root, 'android/variables.gradle');
const appGradlePath = path.resolve(root, 'android/app/build.gradle');
const launcherBgPath = path.resolve(
  root,
  'android/app/src/main/res/values/ic_launcher_background.xml'
);
const javaSrcDir = path.resolve(root, 'scripts/android-src');
const javaDestDir = path.resolve(root, 'android/app/src/main/java/com/pingback/finder');
const resXmlSrcDir = path.resolve(root, 'scripts/android-res/xml');
const resXmlDestDir = path.resolve(root, 'android/app/src/main/res/xml');

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}`);
  process.exit(1);
}

// 1. Copy native Android Java sources for screen-off foreground service, Device Admin, boot receiver & plugin
if (fs.existsSync(javaSrcDir)) {
  fs.mkdirSync(javaDestDir, { recursive: true });
  for (const file of fs.readdirSync(javaSrcDir)) {
    if (file.endsWith('.java')) {
      fs.copyFileSync(path.join(javaSrcDir, file), path.join(javaDestDir, file));
      console.log(`Copied native Android source: ${file}`);
    }
  }
}

// 1b. Copy native Android XML resources (Device Admin policy XML, etc.)
if (fs.existsSync(resXmlSrcDir)) {
  fs.mkdirSync(resXmlDestDir, { recursive: true });
  for (const file of fs.readdirSync(resXmlSrcDir)) {
    if (file.endsWith('.xml')) {
      fs.copyFileSync(path.join(resXmlSrcDir, file), path.join(resXmlDestDir, file));
      console.log(`Copied native Android XML resource: ${file}`);
    }
  }
}

// 2. Patch AndroidManifest.xml with universal Android 8–17 & screen-off foreground permissions
let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.CAMERA',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MICROPHONE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.ACCESS_NOTIFICATION_POLICY',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.INTERNET',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.POST_NOTIFICATIONS',
];

const features = [
  { name: 'android.hardware.camera', required: 'false' },
  { name: 'android.hardware.camera.flash', required: 'false' },
  { name: 'android.hardware.microphone', required: 'false' },
  { name: 'android.hardware.location', required: 'false' },
  { name: 'android.hardware.location.gps', required: 'false' },
  { name: 'android.hardware.sensor.accelerometer', required: 'false' },
];

const oemQueryPackages = [
  'com.coloros.safecenter',
  'com.oplus.battery',
  'com.oplus.safecenter',
  'com.miui.securitycenter',
  'com.iqoo.secure',
  'com.vivo.permissionmanager',
  'com.samsung.android.lool',
  'com.huawei.systemmanager',
];

const toInsert = [];

for (const perm of permissions) {
  if (!xml.includes(`android:name="${perm}"`)) {
    toInsert.push(`    <uses-permission android:name="${perm}" />`);
  }
}

for (const feat of features) {
  if (!xml.includes(`android:name="${feat.name}"`)) {
    toInsert.push(
      `    <uses-feature android:name="${feat.name}" android:required="${feat.required}" />`
    );
  }
}

const missingQueries = oemQueryPackages.filter((pkg) => !xml.includes(`android:name="${pkg}"`));
if (missingQueries.length > 0 && !xml.includes('<queries>')) {
  toInsert.push(
    `    <queries>\n` +
      missingQueries.map((pkg) => `        <package android:name="${pkg}" />`).join('\n') +
      `\n    </queries>`
  );
}

if (toInsert.length > 0) {
  const appTagIndex = xml.indexOf('<application');
  if (appTagIndex === -1) {
    console.error('Could not locate <application tag in AndroidManifest.xml');
    process.exit(1);
  }
  xml =
    xml.slice(0, appTagIndex) +
    toInsert.join('\n') +
    '\n\n    ' +
    xml.slice(appTagIndex).trimStart();
  console.log(`Added ${toInsert.length} Android permission/feature entries.`);
} else {
  console.log('All Android permissions and features are already present.');
}

// Harden <application> attributes for privacy & Android 8–17 compatibility
const appAttrs = [
  { name: 'android:allowBackup', value: 'false' },
  { name: 'android:usesCleartextTraffic', value: 'false' },
  { name: 'android:supportsRtl', value: 'true' },
  { name: 'android:enableOnBackInvokedCallback', value: 'true' },
];

xml = xml.replace(/<application\b([^>]*)>/, (_match, rawAttrs) => {
  let updated = rawAttrs;
  for (const attr of appAttrs) {
    const attrRegex = new RegExp(`\\b${attr.name}="[^"]*"`);
    if (attrRegex.test(updated)) {
      updated = updated.replace(attrRegex, `${attr.name}="${attr.value}"`);
    } else {
      updated = `${updated}\n        ${attr.name}="${attr.value}"`;
    }
  }
  return `<application${updated}>`;
});

// Allow MainActivity to appear directly above the lock screen when an alert wakes the phone
xml = xml.replace(/<activity\b([^>]*android:name="\.MainActivity"[^>]*)>/, (_match, rawAttrs) => {
  let updated = rawAttrs;
  for (const attr of [
    { name: 'android:showWhenLocked', value: 'true' },
    { name: 'android:turnScreenOn', value: 'true' },
  ]) {
    const attrRegex = new RegExp(`\\b${attr.name}="[^"]*"`);
    if (attrRegex.test(updated)) {
      updated = updated.replace(attrRegex, `${attr.name}="${attr.value}"`);
    } else {
      updated = `${updated}\n            ${attr.name}="${attr.value}"`;
    }
  }
  return `<activity${updated}>`;
});

// Register PingBackForegroundService, StopAlertReceiver, DeviceAdminReceiver & BootReceiver inside <application>
const componentsToInsert = [];
if (!xml.includes('com.pingback.finder.PingBackForegroundService')) {
  componentsToInsert.push(
    `        <service\n` +
      `            android:name="com.pingback.finder.PingBackForegroundService"\n` +
      `            android:enabled="true"\n` +
      `            android:exported="false"\n` +
      `            android:foregroundServiceType="microphone|mediaPlayback" />`
  );
}
if (!xml.includes('com.pingback.finder.StopAlertReceiver')) {
  componentsToInsert.push(
    `        <receiver\n` +
      `            android:name="com.pingback.finder.StopAlertReceiver"\n` +
      `            android:enabled="true"\n` +
      `            android:exported="false" />`
  );
}
if (!xml.includes('com.pingback.finder.PingBackDeviceAdminReceiver')) {
  componentsToInsert.push(
    `        <receiver\n` +
      `            android:name="com.pingback.finder.PingBackDeviceAdminReceiver"\n` +
      `            android:label="PingBack Security Admin"\n` +
      `            android:permission="android.permission.BIND_DEVICE_ADMIN"\n` +
      `            android:enabled="true"\n` +
      `            android:exported="true">\n` +
      `            <meta-data\n` +
      `                android:name="android.app.device_admin"\n` +
      `                android:resource="@xml/device_admin_policies" />\n` +
      `            <intent-filter>\n` +
      `                <action android:name="android.app.action.DEVICE_ADMIN_ENABLED" />\n` +
      `            </intent-filter>\n` +
      `        </receiver>`
  );
}
if (!xml.includes('com.pingback.finder.BootReceiver')) {
  componentsToInsert.push(
    `        <receiver\n` +
      `            android:name="com.pingback.finder.BootReceiver"\n` +
      `            android:enabled="true"\n` +
      `            android:exported="true">\n` +
      `            <intent-filter>\n` +
      `                <action android:name="android.intent.action.BOOT_COMPLETED" />\n` +
      `                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />\n` +
      `                <action android:name="android.intent.action.QUICKBOOT_POWERON" />\n` +
      `            </intent-filter>\n` +
      `        </receiver>`
  );
}

if (componentsToInsert.length > 0) {
  const closeAppIdx = xml.lastIndexOf('</application>');
  if (closeAppIdx === -1) {
    console.error('Could not locate </application> tag in AndroidManifest.xml');
    process.exit(1);
  }
  xml =
    xml.slice(0, closeAppIdx) +
    componentsToInsert.join('\n\n') +
    '\n    ' +
    xml.slice(closeAppIdx);
  console.log(`Registered ${componentsToInsert.length} Android service/receiver component(s) in AndroidManifest.xml.`);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Updated AndroidManifest.xml cleanly.');

// 3. Enforce minSdkVersion = 26 (Android 8.0 Oreo) while keeping Capacitor 7 compile/target SDK
if (fs.existsSync(variablesPath)) {
  let vars = fs.readFileSync(variablesPath, 'utf8');
  if (/minSdkVersion\s*=\s*\d+/.test(vars)) {
    vars = vars.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 26');
  } else {
    vars = vars.replace(/ext\s*\{/, 'ext {\n    minSdkVersion = 26');
  }
  fs.writeFileSync(variablesPath, vars, 'utf8');
  console.log('Configured minSdkVersion = 26 (Android 8.0+ through Android 16/17).');
}

// 4. Ensure 16 KB page-size compatible packaging in android/app/build.gradle (Android 15/16/17 ready)
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('useLegacyPackaging')) {
    gradle = gradle.replace(
      /android\s*\{/,
      `android {\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = false\n        }\n    }`
    );
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
    console.log('Enabled 16 KB page-size aligned packaging (Android 15/16/17 ready).');
  }
}

// 5. Match adaptive launcher icon background to PingBack obsidian #111318
fs.mkdirSync(path.dirname(launcherBgPath), { recursive: true });
fs.writeFileSync(
  launcherBgPath,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#111318</color>\n</resources>\n`,
  'utf8'
);
console.log('Set adaptive launcher icon background to #111318.');
