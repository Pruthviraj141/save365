# Save365 Implementation Plan

- [x] **1. Domain & persistence** — Pure date math, `ledger.v1` schema/validation, INR formatting, backup JSON, Capacitor Preferences store (`Save365` / `ledger.v1`), and Vitest suite (`8/8` passing).
- [x] **2. Screens & motion** — Ivory & Ink Blue / Graphite & Slate theme, Fraunces + Inter local fonts, two-page horizontal swipe track, 365-block Challenge grid with press/save/undo motion, interactive Insights journal (progress ring, milestones, Today's pick, 12-week heatmap, tiers, monthly chart, history), and Settings sheet.
- [x] **3. Native Android** — Custom adaptive icon & splash, `Save365Native` bridge (system bars, SAF backup/restore, widget refresh, launch intent tab), Compact & Wide RemoteViews widgets, non-exact daily reminders, backup rules, and manifest hygiene.
- [x] **4. Testing & verification** — ESLint (`0` errors), Vitest (`8/8`), TypeScript + Vite production build, `npx cap sync android`, and XML validation (`24/24`).
- [ ] **5. CI & APK delivery** — Commit & push `main`, monitor GitHub Actions, download and verify `Save365-debug.apk`.
