# SwapSpace Mobile (Flutter)

Android and iOS client (`page.swapspace.app`) for SwapSpace, built against the single authoritative Express API (`api/`) and Supabase Auth.

## Setup

1. Copy `env.example.json` to `env.local.json` (gitignored):
   ```bash
   cp env.example.json env.local.json
   ```
2. Fill in `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `TURNSTILE_SITE_KEY` (same public values used in `web/.env.local`).
   - `API_ORIGIN` defaults to `https://api.swapspace.page` so physical phones work right away.
   - For a local API running on port `4000`:
     - **Android emulator:** set `"API_ORIGIN": "http://10.0.2.2:4000"`
     - **iOS Simulator:** set `"API_ORIGIN": "http://localhost:4000"`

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

## Architecture notes

- **Thin client:** all business rules, allowed modes, status labels, permissions (`viewerCan`), and exchange `nextStep` prompts come from `/api/v1`.
- **Feature-first layout:** `lib/core/` (config, Design v3 theme tokens, Dio API client, router, shared widgets, PKT/email/availability helpers) + `lib/features/` (plain handwritten Dart models + standard Riverpod providers, no `build_runner` codegen).
- **Firebase (planned in Slice F5):** Express + PostgreSQL + Supabase Auth remain the source of truth; Firebase will power native FCM push notifications (triggered from `api/src/services/notification.service.ts`) and Crashlytics.
