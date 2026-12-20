import fs from 'fs';
import path from 'path';

const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}`);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.CAMERA',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
];

const features = [
  { name: 'android.hardware.camera', required: 'false' },
  { name: 'android.hardware.camera.flash', required: 'false' },
  { name: 'android.hardware.microphone', required: 'false' },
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

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log(`Added ${toInsert.length} Android permission/feature entries.`);
} else {
  console.log('All Android permissions and features are already present.');
}
