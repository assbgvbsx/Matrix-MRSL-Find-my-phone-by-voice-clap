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
   - Click the finished **Build Android APK** run.
   - Scroll down to **Artifacts** and click **PingBack-APK** to download the `.zip` file.
   - Extract **PingBack-Android.apk** on your Android phone, tap it to install, and allow microphone / camera permissions when prompted.

## What Works Offline Inside the APK
- Clap detection (100% on-device)
- Ringtone / notification tone presets and custom uploaded ringtone
- Hardware vibration patterns
- Rear camera LED flashlight and bright screen strobe
- Local Recovery Card, on-device last-known GPS snapshot, PIN lock, and Wipe All Local Data
- Google Find My Device (Find Hub) direct launch link

*Note:* The optional **Google Gemini** text helper requires a hosted server URL (since a standalone offline APK does not run the Express backend inside the phone). All core lost-phone finder and privacy features work directly inside the APK without any server.
