# AarogyaSeva Android App (PWA + Trusted Web Activity)

AarogyaSeva uses **Trusted Web Activity (TWA)** so that the Android app opens your deployed HTTPS AarogyaSeva website in full-screen app mode:
- **Normal website updates** (UI edits, new translations, Sevak updates, content fixes) load directly from your HTTPS website on reload **without building or installing a new APK**.
- **Native app changes** (app name, package ID, launcher icon, signing key, Android permissions, or host domain change) **do require rebuilding and reinstalling the APK**.

## Why an APK Could Not Be Built Automatically Yet

1. **No Deployed Public HTTPS Website URL:** Right now the repository is configured only for local development (`http://localhost:5173` and `http://127.0.0.1:8000`). Android TWA and Digital Asset Links require an `https://` origin.
2. **Bubblewrap CLI Not Preinstalled:** Your machine has Android SDK (`%LOCALAPPDATA%\Android\Sdk` with `platforms\android-35`, `build-tools\35.0.0`) and Android Studio JBR JDK (`C:\Program Files\Android\Android Studio\jbr`), while `@bubblewrap/cli` and your deployed domain / signing keystore are still needed.

## Step-by-Step Setup After Deploying AarogyaSeva over HTTPS

1. **Deploy backend + frontend cleanly under HTTPS:**
   - Host FastAPI backend over HTTPS and set `CORS_ORIGINS` in `backend/.env` to include your deployed `https://your-domain.com`.
   - Build frontend (`npm --prefix frontend run build`) with `VITE_API_BASE_URL=https://your-domain.com/api` (or same-origin `/api` proxy in nginx) so `https://your-domain.com/manifest.webmanifest` and PNG icons are live.
2. **Run the TWA builder script (outside repo keystore path keeps secrets out of git):**
   ```powershell
   .\android-twa\build-twa-apk.ps1 -WebsiteUrl "https://your-domain.com" -PackageId "org.example.aarogyaseva"
   ```
3. **Verify Domain Ownership (Digital Asset Links):**
   - Copy the printed `SHA256` fingerprint and your `$PackageId` into `frontend/public/.well-known/assetlinks.json`.
   - Redeploy so `https://your-domain.com/.well-known/assetlinks.json` returns HTTP `200` with `application/json`.
   - Without `assetlinks.json`, Chrome renders a browser address bar at the top; once verified, the app runs full-screen with no browser bar.
4. **Install on Your Android Phone:**
   - Connect USB debugging or copy `output/apk/aarogyaseva-twa.apk` to your phone and install it (or run `adb install -r output\apk\aarogyaseva-twa.apk`).
5. **Signing Key Security:**
   - Never commit `.keystore` or `.jks` files or keystore passwords into git. Keep release keystores in encrypted backup storage (`%USERPROFILE%\.aarogyaseva-android\` or cloud KMS / Play App Signing).
