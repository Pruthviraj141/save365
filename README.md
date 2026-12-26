# Save365

Offline-first Android savings tracker for the ₹1–₹365 challenge (365 unique blocks totaling **₹66,795**). No backend, accounts, ads, tracking, or network API calls.

## Features

- **Challenge board:** Clean grid of ₹1–₹365 blocks with instant press feedback, smooth completion crossfade/check reveal, and a 4.5 s Undo snackbar. No clutter or stats on the board screen.
- **Interactive swipe navigation:** Two-page horizontally translated track (Challenge & Insights) with independent scroll preservation, soft edge resistance, and animated bottom-tab indicator.
- **Insights journal:** Total saved of ₹66,795, remaining amount, money vs block progress, active days, current/longest streak (calendar-day math), monthly bar chart, and descending history.
- **Offline settings & backup:** System/Light/Dark theme (Ivory & Ink Blue / Graphite & Slate), haptics toggle, neutral daily reminder, widget total privacy toggle, SAF JSON export/import with preview, and reset (keeps preferences).
- **Android home-screen widgets:** Compact (block count) and Wide (total + progress + Save action) RemoteViews widgets reading the same private Capacitor Preferences store (`Save365` / `ledger.v1`).

## Architecture

- `src/domain/` — Pure ledger schema, validation, calendar-day arithmetic, backup serialization, and Vitest tests.
- `src/platform/` — Capacitor Preferences storage, haptics, non-exact daily notifications (`@capacitor/local-notifications`), and `Save365Native` bridge.
- `src/app/` — Single `LedgerProvider` hydrating before interaction and serializing persistent mutations with rollback on write errors.
- `src/features/` — `challenge/`, `insights/`, and `settings/`.
- `android/` — Capacitor 8 Android shell (`com.pruthviraj141.save365`), `Save365NativePlugin`, Compact & Wide widgets, Ivory/Graphite resources, and `WidgetLedgerReaderTest`.

## Local commands

```bash
nvm use 24
npm ci
npm run dev          # Fast browser preview
npm run check        # eslint + vitest + tsc + vite build
npm run android:sync # build + cap sync android
```

## Backup, reminders & widgets

- **Backup before uninstalling:** Automatic cloud backup is disabled (`android:allowBackup="false"` and `Save365.xml` excluded) to keep financial records private. Always export a JSON backup from **Insights → Settings → Export** before uninstalling or switching devices.
- **Daily reminders:** Uses a single inexact recurring schedule (`isExactNotification: false`, `SCHEDULE_EXACT_ALARM` stripped from the manifest) with neutral copy: *"Pick any unmarked amount for today."* Battery optimization, force-stop, or Doze may delay delivery. Automatically paused when all 365 blocks are saved.
- **Widgets:** Both widgets read `SharedPreferences("Save365")` key `"ledger.v1"` directly and refresh on save, undo, remove, theme/privacy change, restore, reset, boot, and time/timezone changes.

## CI & signed releases

- **Debug APK:** `.github/workflows/android.yml` runs on pushes/PRs to `main`, builds `:app:testDebugUnitTest :app:assembleDebug`, verifies with `apksigner`, computes SHA-256, and uploads `Save365-debug`.
- **Signed release APK:** `.github/workflows/android-release.yml` is manual (`workflow_dispatch` on `main`, `release` environment). Configure these four GitHub secrets in the `release` environment:
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`

  Generate a personal keystore once outside the repo (`keytool -genkeypair -v -keystore save365-release.jks -alias save365 -keyalg RSA -keysize 2048 -validity 10000`) and never commit it. Always keep the same keystore and monotonically increment `version_code` for in-place updates.
