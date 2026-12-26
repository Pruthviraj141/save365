# Save365 — Build, polish and deliver the Android application

## Mission

Act as a senior mobile engineer and motion designer working in my Antigravity IDE. Implement the complete Save365 application in my existing local project connected to https://github.com/Pruthviraj141/save365. Finish with a working, installable APK built by GitHub Actions and give me its exact path and verified Actions link.

I care most about a beautiful daily-use experience: soft ivory stationery, classic ink blue, precise spacing, delightful touch feedback, interactive page swipes, elegant bottom sheets and smooth animations. Build an original Android interface with the refinement and fluidity people associate with well-designed iOS apps. Keep Android's real system controls, Back behavior, accessibility and edge-to-edge support. Do not copy Apple's proprietary interfaces, branding, fonts or device chrome.

This is a small personal offline app, so optimize for development speed and maintainability. Implement now; do not stop at planning, mockups or scaffolding. Never claim a successful build, install or feature test without evidence.

## 1. Efficient execution order

1. Inspect the current folder, project instructions, Git status/remotes, package.json/lockfile, shadcn configuration, Android project and Actions workflow. Keep my changes and existing application ID. The intended repository is Pruthviraj141/save365, default branch main. The remote may be empty while my local starter already exists. Do not overwrite a working project or create a nested app.
2. Create a short PLAN.md with five implementation milestones: domain + persistence; screens + motion; native features; testing; APK. Use it as a checklist, not a lengthy planning document. Keep executing and update statuses after verification.
3. Reuse React + Vite + TypeScript, Tailwind v4, shadcn/ui, Motion, Lucide, Capacitor 8, npm, Vitest, Node 24 and existing Gradle wrapper/Java 21/SDK settings. Match official Capacitor plugin majors to core. Keep the lockfile. If the checkout truly has no project, initialize a single Vite React-TS app in the current Git root and add those dependencies, configure @/ aliases and webDir dist, then add Android once with ID com.pruthviraj141.save365. Prefer the existing working dependencies over upgrades.
4. If SHADCN-PENDING.md exists or UI components are missing, finish shadcn initialization for Vite/Tailwind v4 and add only button, sheet, alert-dialog, switch, label and sonner where needed. Correct configuration/aliases first. Do not repeatedly reinitialize shadcn or install an entire component collection. Inspect installed CLI help if a command differs. Remove the pending note only after the actual install is verified.
5. Work in coherent passes. Use a small set of reusable components and pure domain functions. Test each important path while implementing. Avoid speculative features, redundant abstractions, dependency churn, repeated full Android builds and elaborate enterprise documentation. Do one focused visual review and fix defects before the final CI run.
6. Fedora has 8 GB RAM. Use the web preview for fast iteration. Do not install Android Studio/emulators, Docker or servers for this task. Use GitHub Actions and the generated Gradle wrapper to compile Android. If local Android tooling already exists, use it for quick verification.

No backend, AI integration, cloud sync, account, profile, authentication, Firebase, database server, tracking, ads, remote fonts or runtime API calls. This is an offline manual record of savings, never a bank, payment or investment execution app.

## 2. Product rules — do not change

- Exactly 365 distinct blocks, representing whole rupee amounts ₹1 through ₹365. The grid is ascending by amount, not arranged by date or weekday. There is no month grouping, day-of-year amount assignment, daily minimum, penalty, deadline, reset by year or future lock.
- Any unmarked amount is selectable on any date. If I save ₹50 today and ₹30 tomorrow, only blocks 50 and 30 are completed. Total ₹80, 2 completed, 363 available, 2 actual saving dates. Both amounts can also be saved on the same date; this produces 2 completed blocks but only 1 active day.
- Every amount counts once. All 365 sum to ₹66,795. Remaining money = 66,795 minus total. Amount progress and block progress are distinct.
- User records money already set aside. Never initiate actual transactions or auto-complete blocks.
- A single tap on an unmarked square records it. Repeat taps must not double-count or toggle it off. Show a short Undo action. Tapping a completed square opens details with amount, local date/time and explicit Remove; use confirmation before removing. Undo targets the exact saved record and must not delete a later re-added amount.

### State and storage

Use one versioned ledger document in Capacitor Preferences. Set a stable group (e.g. Save365) and key (e.g. ledger.v1), or preserve the actual existing established identifiers/schema and migrate safely if needed. Native widget and any native reminder logic read this same private store. Document the schema. Entries keyed by canonical integer rupee amount string contain a UTC ISO savedAt and the recorded YYYY-MM-DD localDate. Settings include theme (system/light/dark), haptics, reminder enabled/time and hide-widget-total. No mutable cached sums. Derive statistics from entries. Use integer rupees and INR formatting via Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',maximumFractionDigits:0}).

Keep one React store/provider and small pure functions for validate, add, remove, statistics and calendar-day arithmetic. Suggested structure: src/domain, src/features/challenge, src/features/insights, src/components/ui, src/platform, src/app. No Redux or heavy router required. Browser preview can use its own localStorage/Preferences web implementation; never seed actual user data.

Hydrate before enabling interactions. Serialize persistent mutations, guard rapid taps and race conditions, avoid initial empty-state writes, handle StrictMode listeners and rollback on write errors with a retryable message. After persistence succeeds, confirm save/undo and request widget refresh. A native widget/haptic error must not invalidate saved money. Invalid or unknown stored versions must not be silently overwritten.

Compute unique days, current/longest streak and monthly totals using stored localDate, sorting by actual calendar date. Consecutive dates count once even if several blocks were saved on one. Current streak may end today or yesterday; older gaps yield zero. Longest streak is independent. Avoid dividing elapsed milliseconds by 24 hours; handle month/year boundaries, leap days and timezone changes. Refresh today-dependent stats on resume.

## 3. Locked design direction — Ivory & Ink Blue

Discard the prior mint-green, dark green/charcoal and emerald theme completely. Remove conflicting colors from generated shadcn tokens, CSS, toasts, progress bars, charts, widgets, icons, splash screen and Android resources. No pink-by-default, neon, gradients, glassmorphism, saturated blue, decorative illustrations or heavy dashboard cards.

Use one theme system with semantic CSS variables, not scattered hardcoded colors. Map shadcn background/foreground/card/primary/primary-foreground/muted/border/ring/destructive and dedicated tile tokens properly to this palette. Use the following approved HEX values. If using Tailwind v4 and @theme inline, test actual compiled values.

| Role | Light — Ivory & Ink Blue | Dark — Graphite & Slate |
| --- | --- | --- |
| Canvas | #F7F5F0 | #191B20 |
| Nav/sheet surface | #FAF8F3 | #20232A |
| Unchecked tile | #EAE7E0 | #2A2D33 |
| Primary text | #242830 | #F0EDE6 |
| Muted text | #5D6067 | #B4B6BC |
| Completed tile/primary | #35495E | #B0BECC |
| Completed text/check | #FAF8F3 | #202B36 |
| Subtle divider | #D8D4CC | #3C4048 |
| Focus ring | #35495E | #B0BECC |
| Destructive text | #963C3C | #F1AAAA |

Warm, softly tinted neutrals dominate. Ink blue is used for completed squares, active tab, primary buttons and chart marks. Dark mode uses neutral graphite, desaturated slate and warm white. Never reintroduce green as the “success” color. Preserve visible text contrast (normal text at least 4.5:1); identify completion using number + checkmark as well as fill. Respect system theme by default and allow manual Light/Dark/System in settings. Update Android status/nav bar appearance, launch/splash assets and app window background to prevent white flashes on theme transitions. Use one safe-area strategy compatible with the actual Capacitor WebView version.

### Typography and composition

- Prefer locally bundled Inter Variable (only if available via a small local font package; otherwise use Android/system sans). No network font load; ensure ₹ renders. Use tabular numerals for grid and statistics.
- Normal labels 13–14px; grid numbers 15–17px with medium/semibold weight; section headings 16–20px; hero amount on Insights 34–40px. Use readable line heights and restrained weight contrast. Do not force tiny type at narrow or large-font widths.
- Use 4/8px spacing rhythm, 12–16px horizontal padding, 10–12px corners on blocks, 20–24px sheet corners, flat surfaces, sparse separators and almost no shadows. Avoid large empty gaps or stacking many bordered cards.
- Custom Save365 icon: a simple ink-blue square with a small grid/checked-square motif on ivory. No text in launcher icon. Reuse simple vector/native assets. Keep the splash very brief and match theme. No artificial loading delay.

## 4. Challenge screen — amount grid only

The first and default screen must show only the amount board and the two-tab bottom navigation. No title/header, logo, greeting, totals, stats, “Today”, calendar, month label, filters, search, CTA, floating action button, progress indicator or explanatory banner. A temporary save/undo message and requested details sheet are allowed.

Render all 365 lightweight semantic buttons in a stable vertical CSS grid; columns using repeat(auto-fit, minmax(48px, 1fr)) or responsive fixed column count, 6px gap, 12px side padding. Approximately 5 columns at 320px, 6 at 360–390px, 7 at 412px if actual available width allows. Keep minimum 48px touch targets, square blocks, exact alignment, and final partial row left aligned. At larger font sizes reduce columns as required. On wide screens bound the board width. Reserve space below for fixed navigation and safe-area insets. The grid scrolls vertically from 1 to 365, with no nested vertical scroll and no visible scroll jank.

An unchecked cell displays a centered plain numeral; completed cell keeps the same numeral and adds a small check in the upper corner, with the approved filled color. Do not replace numbers by checks or change layout upon selection. Use semantic accessible name “₹50, available” or “₹50, saved”, aria-pressed, keyboard focus and a clear focus ring. No repeated ₹ symbol inside cells. Never mark while scrolling, swiping, multitouching or cancelling a gesture.

A successful tap immediately animates the individual selected square after durable save, lightly vibrates if enabled, and displays “₹50 saved” with Undo for about 4–5 seconds over a small unobtrusive snackbar above navigation. Do not cover content permanently or stack toasts. A completed-cell details sheet can remove the record with confirmation. Retain both tab scroll positions through page changes, saves, undo and sheet dismissal.

## 5. Motion system — highest design priority

The app must feel responsive and alive. Prioritize direct manipulation, consistent easing, and fluid transitions over conspicuous decorations. Use Motion from motion/react for the page track, tab indicator and selected high-value transitions. Use CSS for repeated cell states; do not create 365 heavyweight Motion instances.

Implement these interactions and verify them in the running app:

| Interaction | Required feel / target |
| --- | --- |
| Finger presses an amount | Responsive scale 1 → 0.96; about 80–100ms; press state begins instantly but no deposit on touchstart |
| Successful save | Return with restrained spring (e.g. stiffness 420, damping 29); fill crossfade 150–190ms, check scale/opacity reveal 150ms; one light native haptic only after persistence |
| Cancelled press / scroll | Recover to 1 with no save, haptic or phantom click |
| Undo / remove | Reverse fill and check smoothly in 160–200ms; stable cell geometry |
| Page drag | The adjacent screen visibly follows horizontal finger movement in real time, with no blank frame |
| Release and page snap | Decisive drag/flick commits, otherwise springs back; typically 240–330ms, settle around 300ms |
| Bottom-tab tap | Same shared horizontal slide mechanism as swipe; active-state indicator slides/fades in sync |
| Sheet open / close | Bottom sheet travels vertically, overlay fades; restrained 250–320ms spring/easing, reversible |
| Snackbar | Slide up 8–12px and fade in/out, about 180–220ms; no stacked animations |
| Insights number changes | Brief 280–380ms interpolated number, final exact amount; no counting on every render |
| Progress / monthly bars | 250–350ms ease-out on meaningful value changes; use transform/scale where practical |
| Full 365 completion | One tasteful check/celebration animation after the last confirmed save, no confetti spam |

### Swipe and scroll requirements

- Two pages (Challenge and Insights) are mounted/preserved. Use one horizontally translated two-page track; each page has its own independent vertical scrolling, clipped to viewport. No route reload and no reset to top when changing pages. Prefer compositor-friendly translate3d/transform and opacity. Motion values should follow dragging without rerendering all cells each frame.
- Tap tabs or swipe across content. Swipe left from Challenge to Insights, right from Insights to Challenge. Clamp ends and apply soft resistance; no looping.
- Use pointer/gesture direction lock after a small slop (around 8–12px). Only switch after an intentional horizontal motion, e.g. distance >= 20% of page width or a decisive flick (about 500px/s with a meaningful minimum movement). Tune from testing, not blindly. touch-action: pan-y pinch-zoom, respect Android edge-back, allow ordinary vertical scrolling and keyboard navigation. CSS overflow/drag strategy must work in Android WebView.
- Suppress activation after a scroll/swipe, pointercancel, multi-touch or aborted release; handle capture carefully without trapping vertical scroll. A fast diagonal scroll must not mark a block. Disable underlying page drag when any sheet/dialog is open. Preserve content focus and scroll when returning.
- Bottom nav: fixed compact bar, two outline Lucide icons and labels Challenge/Insights. Ink/slate active accent with a small animated indicator; no giant pill, oversized central button or fake iOS home gesture bar. Native Android Back dismisses overlay first, then moves Insights to Challenge, then uses normal Android exit behavior.
- Honor prefers-reduced-motion (including practical reduced/instant translations, check fade and counters); keep confirmations available. Announce only the final saved state for screen readers.
- Avoid per-frame layout reads, animating width/height of 365 cells, permanent will-change on every cell, blurred backdrop layers, continuous loops, staggered animation of 365 items, heavy shadows or a new animation package. Make smooth scrolling and a responsive frame budget the priority. Do not claim “120 FPS” without device measurement.

## 6. Insights and settings

Insights is the only in-app place to see cumulative money. Design it like a quiet premium money journal:

1. Header “Insights” and a small settings gear.
2. Large total saved, “of ₹66,795”, thin money progress and remaining amount.
3. Compact aligned statistics: completed/365, remaining blocks, unique active days, current and longest streak, and block percentage. Make money percentage and block percentage unambiguous.
4. Simple monthly chart using accessible lightweight CSS/SVG bars and numeric values with month/year; this month's saved amount. No heavy dashboard/chart dependency unless already justified. Include useful empty state.
5. Recent history, sorted descending, with +₹amount, date/time, and entry details. No artificial expenses or dummy data.

Use flat sections and fine separators instead of a wall of cards. All calculations are live from the ledger. Use the same palette, typography, spacing and motion as the board. Keep content comfortable on small mobile screens.

Settings opens via shadcn Sheet or equivalent accessible bottom sheet. Include Light/Dark/System, haptics on/off, daily reminder on/off, local time (default 08:00), test reminder, widget amount visibility, local backup/export, restore, reset with explicit confirmation. Settings does not become a third navigation tab. Native Back closes the top overlay, and keyboard opening must not hide time or dialog actions.

### Backup — minimal but real

Use versioned JSON export/import through Android system document picker (ACTION_CREATE_DOCUMENT / ACTION_OPEN_DOCUMENT) via a small Capacitor plugin where needed. Never use broad storage permission or send data to the network. Use a browser download and file picker for web preview only. Validate schema version, file size, valid integer amounts 1..365, ISO/local dates, uniqueness and settings. Export entries as an array for duplicate detection. Show imported count and sum before confirmed replacement. Preserve previous ledger on cancellation/error, disable automatic cloud backup of private ledger where feasible through Android backup rules, and never commit or log actual backup contents. Reset entries only (keep preferences) with confirmation and offer export first. Reconcile widgets and reminders after restore/reset.

## 7. Android reminders and widget — native, offline

### Reminders

Use @capacitor/local-notifications (compatible major) with a stable notification channel and IDs. Default setting 08:00 local, reminders enabled only when explicitly authorized by the user. Request Android notification permission in context; handle denied/changed permission gracefully and provide access to settings/test notification. Never block saving if denied.

Use neutral private copy: “Pick any unmarked amount for today.” No suggested day-of-year rupee amount, lock-screen totals or automatic record. Notification tap opens Challenge for both cold and warm launch. No server/push service/cron/JS timer. Use a single OS-managed recurring schedule; cancel/replace stale reminder when time or enabled flag changes, restore after reboot/time change through supported plugin/native mechanisms, suppress all future reminders at full completion and restore eligibility after remove/reset. Reconcile on app resume. For today-after-saving suppression, prefer the installed plugin's supported scheduling behavior; if a reliable skip-today is unavailable, use a simple inexact native next-alarm receiver reading the same private ledger, or retain a clearly documented daily generic reminder rather than fragile parallel scheduling. Never introduce two competing schedulers or schedule 365 alarms. Avoid requesting precise alarm privilege for this routine habit. Check merged manifest and actual platform support. Explain battery optimizations, force-stop limitations and Android OS scheduling delays honestly.

### Widgets

Build real Android home-screen widgets using existing Java/native XML RemoteViews and AppWidgetProvider. Avoid Compose/Glance migration solely for widgets.

- Compact widget: lightweight board icon, completion count or “Choose amount”; tap opens Challenge.
- Wide widget: ₹ total (unless privacy toggle hides it), completed/365 and a thin progress bar; tap opens Insights or Challenge through clear shortcuts.
- Apply Ivory & Ink/Graphite colors and native theme resources. Use responsive size, legible text, no heavy media. Match the amount privacy preference.
- Read exact Capacitor Preferences SharedPreferences group/key. No second editable ledger. Refresh after committed save, undo, remove, theme change, restore and reset, on add/reconfigure/resize and reboot. Handle invalid/missing data safely.
- Implement distinct explicit immutable PendingIntents and native-to-JS navigation for both cold launch and onNewIntent. App and widget must agree on data; widget never silently marks money. Keep the Capacitor bridge small, register it correctly, and isolate native errors from successful ledger operations.

## 8. Tests, visual refinement and APK pipeline

### Essential verification

Write small deterministic Vitest domain tests and targeted interaction checks. Reuse existing tooling rather than creating an extensive test framework. At minimum:

- Fresh ledger: all 365 unique amounts, total ₹0, board contains no stats.
- Save 365 first: correct date and amount; no earlier amount required.
- Save 50 + 30 on separate dates → ₹80 / 2 blocks / 2 days; same date → ₹80 / 2 / 1.
- Repeated or rapid tap does not duplicate. Undo targets correct record; remove then re-add works.
- All except ₹1 → ₹66,794; all entries → ₹66,795; remove ₹365 → ₹66,430. Both progress measures correct.
- Calendar gaps, year/month changes, leap dates, longest/current streak; local date storage persists.
- Hydration/reload and invalid import/write failure do not lose ledger. Verify offline behavior.
- Scroll/swipe/tap interaction: no accidental save, both pages keep scroll position, sheets block background swipe, undo works and animation reaches correct final state.
- Check 320, 360, 390 and 412px screenshots or live preview; light/dark, large text, reduced motion, last row, Android safe areas, settings and empty state. Fix visual issues rather than just reporting them. Inspect actual web view where available.
- Android permission denied, app closed, toggle/time change, reboot and completion behavior; widgets update after mutations. If physical device/emulator is unavailable, test native code where possible and clearly list remaining on-device checks.

### GitHub Actions — mandatory actual result

Keep Android workflow under .github/workflows. Inspect the real existing versions/config; keep compatible actions, pin package lock and wrapper; avoid wasting time changing a working workflow. CI uses Node 24, Java 21 and SDK platform/build tools matching android/variables.gradle (Capacitor 8 starter uses API 36). Use hosted runner, npm cache and Gradle cache where compatible. Trigger on main push, PR and workflow_dispatch; permissions contents:read for debug. Do not include secrets in debug builds or untrusted PR contexts.

Build sequence: npm ci → lint → Vitest → tsc/Vite production build → npx cap sync android → ./gradlew --no-daemon :app:testDebugUnitTest :app:assembleDebug in android. Run relevant native lint/test if present, with actionable errors; do not hide failures. Preserve executable gradlew, gradle wrapper jar, Android source and package-lock. Do not track node_modules, dist, copied web assets, caches, local.properties, private backup/export files, .env, signing keys or passwords.

A debug APK is mandatory. Copy the actual assembled APK into an artifact staging directory with readable filename Save365-debug.apk, verify it is non-empty and installable-format, verify signature using SDK apksigner, compute SHA-256 and upload as Save365-debug (fail if missing). Prefer a debug applicationIdSuffix .debug if compatible with existing settings, dynamic authorities, widget intents and Capacitor config; avoid breaking an already installed user's package identity. Debug APK is for testing. Do not store debug or release APK binaries in Git. Do not claim any build until Actions succeeds.

For long-term personal use, also create/reuse a manual signed-release workflow restricted to trusted main/ref and release environment. Use existing release signing config if available, otherwise document a simple one-time stable keystore setup and four environment secrets ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD. Never generate or commit keys in the repository or expose secrets to PRs/logs. If valid secrets are already configured and the owner authorizes use, compile a release APK using the same stable app ID and monotonic versionCode, verify certificate and SHA-256, and upload Save365-release.apk. Remove temporary keystore even on error. Do not block debug APK on signing approval/secrets. Clearly distinguish debug from release; future release updates must use same package ID/key and compatible versionCode. Do not auto-publish a public release unless instructed. Artifacts in a public repository may be accessible to others; never include private ledger or credentials.

### Commit, push, obtain APK

I authorize implementation, commits and push to the existing Save365 repository and running its Actions builds. Verify origin exactly matches intended repository, inspect staged diff and exclude private files. Use the existing branch/PR workflow if required; on an empty/new project push main. Never force-push or reset unrelated changes. Commit a clean, human-readable summary.

After final changes push, use gh run list --commit "$(git rev-parse HEAD)" to find the exact run. If main push did not start a workflow and permissions allow it, dispatch it once. Watch the specific run with gh run watch (or actual available GitHub client). If it fails, inspect the failing job log, fix the concrete problem, push and recheck. Reuse caches; avoid repeated blind reruns. If GitHub access/quotas prevent progress, give the precise blocker, verified local results and a single command to resume. Do not silently give me an earlier APK.

When the current commit succeeds, download the verified artifact via gh run download RUN_ID --name Save365-debug --dir "$HOME/Downloads/Save365-APK" (replace RUN_ID with real run ID; use release artifact too if signed). Verify actual filename, checksum and package/signature status. If download tooling is unavailable, provide the exact successful run/artifact URL and command, stating that it was not downloaded locally.

Finish with only the practical handoff:
- Implemented features and key UX/motion decisions.
- Git commit SHA and exact successful Actions run URL.
- APK filename, absolute local path (if downloaded), artifact link, file size and SHA-256; specify debug or release and actual tested/installed status.
- Commands to run locally, and short install/update instructions. Document backup before uninstall, since local data may be lost. README should contain concise setup, architecture, backup/reminder/widget behavior, CI and signed update instructions.
- Tests actually run, any remaining native/device checks or blockers. No false claims or long generic explanations.

Start immediately. Deliver a beautifully animated, focused app and a verified APK, with every important feature implemented in the simplest practical way.
