# How to Get Your PingBack Android APK from GitHub

Your repository now includes an automatic GitHub Actions workflow (`.github/workflows/build-apk.yml`) that turns this web app into an installable Android APK.

## 3 Simple Steps

1. **Push this app to GitHub**
   - In Google AI Studio, click the **GitHub** button and push/sync this project to your repository.
   - Make sure the branch is `main` (or `master`).

2. **Open the APK Build Workflow on GitHub**
   - Open your repository on GitHub and click the **Actions** tab.
   - You will see **Build Android APK** running automatically (or click **Build Android APK → Run workflow** to start it manually anytime).
   - Wait about 3–5 minutes for the green checkmark.

3. **Download & Install the APK**
   - The easiest way is to open the **Releases** tab on your GitHub repository and download **PingBack-Android.apk** directly (you can also download the zip from **Actions → Build Android APK → Artifacts → PingBack-APK**).
   - Tap **PingBack-Android.apk** on your Android phone to install, then allow Microphone and Notification permissions when prompted.

## Turn On Screen-Off Clap Detection (Android 8–17)
1. Open **PingBack** on your phone and scroll to **Screen-Off Background Guard**.
2. Tap **Turn On Screen-Off Guard**. A quiet notification appears confirming offline clap detection is active with zero audio uploaded.
3. Tap **Allow Unrestricted Battery** (especially important on **Realme UI**, **Xiaomi HyperOS/MIUI**, and **Samsung One UI**) so Android does not close the listener when your screen locks.
4. Tap **Test Default Phone Ringtone** to verify your phone's real default ringtone, vibration, and rear LED torch work cleanly.

## About “OK Google” / Gemini When Screen Is Off
- Android locks hardware always-on screen-off hotword listening strictly to the built-in system assistant. No third-party app is permitted to continuously listen for `"OK Google"` while locked.
- To wake Google/Gemini with your screen off, turn on **Google app → Settings → Hey Google & Voice Match** on your phone.
- **PingBack** handles **100% offline clap detection with your screen off** inside the APK, and listens for opt-in voice phrases (`"OK Google"`, `"phone"`, `"mobile"`) while the app is open on screen.

## What Works Offline Inside the APK
- Screen-off offline clap detection (native Android foreground service, zero audio uploaded)
- Real default phone ringtone / notification tone played on the alarm stream (plus presets & custom uploaded tones while open)
- Hardware vibration patterns & rear camera LED flashlight (works even with screen off)
- Lock-screen wake alert notification with a one-tap **Stop** button
- Local Recovery Card, on-device last-known GPS snapshot, PIN lock, and Wipe All Local Data
- Google Find My Device (Find Hub) direct launch link

*Note:* The optional **Google Gemini** text helper requires a hosted server URL (since a standalone offline APK does not run the Express backend inside the phone). All core lost-phone finder and privacy features work directly inside the APK without any server.

