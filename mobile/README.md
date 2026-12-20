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

## Checks

```bash
cd mobile
flutter analyze --fatal-infos
flutter test
flutter build apk --debug
```
