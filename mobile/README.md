# SwapSpace Mobile (Flutter)

Android and iOS client (`page.swapspace.app`) for SwapSpace, built with **Firebase Authentication + Cloud Firestore** (Spark free plan) for live real-time CRUD and integrated with SwapSpace's live **Express REST API** (`https://api.swapspace.page`) as its Web Service.

## One-time Firebase setup (Spark free plan — no credit card)

1. Create a Firebase project in [Firebase Console](https://console.firebase.google.com).
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a **Cloud Firestore** database (e.g. `asia-southeast1` Singapore), then paste the rules from [`firestore.rules`](firestore.rules) into **Firestore → Rules** and publish.
4. Register Android (`page.swapspace.app`) and iOS (`page.swapspace.app`) apps using FlutterFire CLI:
   ```bash
   dart pub global activate flutterfire_cli
   cd mobile
   flutterfire configure --android-package-name=page.swapspace.app --ios-bundle-id=page.swapspace.app
   ```
   This places `android/app/google-services.json` and `ios/Runner/GoogleService-Info.plist`.

## Local config

1. Copy `env.example.json` to `env.local.json` (gitignored):
   ```bash
   cp env.example.json env.local.json
   ```
2. Default values:
   - `API_ORIGIN`: `https://api.swapspace.page` (or `http://10.0.2.2:4000` for Android emulator / `http://localhost:4000` for iOS Simulator against a local API)
   - `ALLOWED_EMAIL_DOMAINS`: `cuiatd.edu.pk` (set to `""` to allow any email during local testing)

## Run locally

```bash
cd mobile
flutter pub get
flutter run --dart-define-from-file=env.local.json
```

### iOS (macOS + Xcode)

```bash
cd mobile/ios && pod install && cd ..
flutter run -d ios --dart-define-from-file=env.local.json
```

## Implemented features (Slices F1–F6)

- **Auth & Verification:** Firebase Auth campus email sign-up/login/reset + branded 6-digit email OTP verification via SwapSpace’s Express API (`/api/v1/mobile-otp/*`).
- **Profile & Public People:** Real-time Firestore profile (`users/{uid}`), compressed avatar picker, live `/api/v1/campuses` & `/api/v1/profile-options`, and `/people/:uid`.
- **Browse, Listings, Needs & Saved:** Real-time Firestore CRUD for `listings/{id}`, `needs/{id}`, and `users/{uid}/saved/{postId}` private study notes, Hero category art, availability picker, search/filter/sort, and live `/api/v1/categories` & `/api/v1/listing-options`.
- **Exchanges:** Full tracked lifecycle (`pending` → `accepted` → `in_progress` → `completed` / `rejected` / `cancelled`) at `exchanges/{id}`, campus meeting planner, mutual-reveal contact sharing (prefilled from private profile, 7-day completion window), and live `/api/v1/exchange-options`.
- **Suggestions & Safety Reporting:** Deterministic explainable suggestions (no `%` scores), verified mutual matches, `Not useful` + `Undo` (`users/{uid}/dismissedSuggestions/{key}`), and private Firestore `reports/{id}` powered by `/api/v1/report-options`.
- **System Status & Themes:** Light/dark DESIGN.md v3 themes (persisted), Navigation Drawer, pull-to-refresh, and live API/Firebase status check (`/status`).

## Checks & Release Build

```bash
cd mobile
flutter analyze --fatal-infos
flutter test
flutter build apk --debug --dart-define-from-file=env.local.json
flutter build apk --release --dart-define-from-file=env.local.json
```

### Android release signing (optional, for Play Store / signed APK distribution)

1. Generate a private upload keystore (keep it outside git; `*.jks` and `android/key.properties` are gitignored):
   ```bash
   keytool -genkey -v -keystore ~/swapspace-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias swapspace
   ```
2. Create `mobile/android/key.properties`:
   ```properties
   storePassword=<your-store-password>
   keyPassword=<your-key-password>
   keyAlias=swapspace
   storeFile=/Users/<you>/swapspace-release.jks
   ```
3. Run `flutter build apk --release --dart-define-from-file=env.local.json` (or `flutter build appbundle --release`). When `android/key.properties` is absent, Gradle falls back to debug signing so local release builds still succeed.
