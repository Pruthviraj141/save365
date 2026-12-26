# Save365 — Add native UPI handoff without redesigning the existing app

## 1. Task

Implement a focused UPI integration in the current Save365 project. Inspect the actual codebase and existing UI/UX before editing. The user has already refined the interface and animations independently. Their current implementation is authoritative; preserve it.

Keep the current Challenge board, Insights, colors, fonts, sizing, navigation, swipes, animations, haptics, local ledger, settings, reminders, widgets, backup and Android build pipeline. Do not recreate the app or restore styling from an earlier master prompt. Add only the onboarding, UPI settings, native payment handoff and minimal supporting logic needed for this feature.

Use the existing React/TypeScript + Capacitor architecture and existing native Android language/toolchain. Prefer a small local Java Capacitor plugin (Kotlin only if the project already uses it) and one typed frontend service. No backend, payment gateway, bank API, SDK for collecting payments, new database, authentication or paid infrastructure. The savings tracker must remain usable offline; the external UPI application needs connectivity to complete a transfer.

## 2. Exact required behavior

For a user with a configured recipient UPI ID:

1. A deliberate tap on an available ₹50 square uses the existing save/mark transaction.
2. Immediately mark ₹50 in the local ledger, preserve the existing completion animation, haptic and Insights/widget updates.
3. As soon as that local write succeeds, hand off to the preferred installed UPI application (or Android's UPI chooser) with the exact same ₹50 amount and the configured recipient UPI ID prefilled.
4. The user authorizes or cancels the payment inside their UPI app. Save365 does not wait for the payment response, display a payment-confirmation dialog or require the user to confirm again after returning.
5. The square remains locally marked even if the external payment is cancelled, fails, is pending, is never completed, or its status cannot be read. The user can use the existing Undo or Remove entry action if needed.

This intentionally records intent to save, not a verified transfer. Make this explicit in the new UPI onboarding/settings with concise copy: "Tapping an amount marks it and opens your UPI app. Transfers aren't verified by Save365. Undo the mark if you don't complete the payment." Do not label the handoff or local mark "Payment successful", "bank verified" or "money transferred"; keep the current manual-savings terminology and clarify that Insights are based on locally recorded amounts. Do not add a post-payment confirmation dialog. Do not interpret app resume, RESULT_OK, a returned intent string, or the launch itself as proof of payment. Never attempt to bypass the UPI app's actual recipient review, authorization or PIN/security screen.

If no UPI ID is configured, the current manual-only behavior remains completely unchanged. Tapping an already marked amount keeps its existing details/undo/remove behavior and never launches or repeats a payment. Removing or undoing a mark does not reverse or refund a bank transaction.

Examples: tap 50 → mark 50 and open UPI for ₹50; tap 365 → mark 365 and open UPI for ₹365. Selecting 30 on another occasion still pays ₹30 regardless of date. No fixed daily amount, cumulative amount or paisa conversion.

## 3. First-launch UPI setup

Show a compact optional setup sheet or screen once, after hydration. Use the project's actual current components, colors, spacing, typography, motion and safe-area handling. Reuse its current onboarding if one exists. Existing users upgrading from a manual-only version may see this setup once, without losing any ledger or preferences.

Fields:
- "Savings account UPI ID" — the recipient's VPA, preferably for the account where the user wants to receive savings. Clarify that this is the destination, not the UPI ID of the account that will be debited.
- Optional "Recipient name" or label for the destination if useful for app compatibility; entered name is not bank-verified.
- "Preferred UPI app" — Ask every time (default), or an actually installed compatible UPI app.
- Save and Skip for now.

Keep Save disabled until syntax validation passes and persist the configuration before closing. Show the exact recipient ID for review. Skip persists an onboarding-completed flag and preserves manual mode. Do not nag on future launches. Do not launch a payment during onboarding, configuration, app startup or restoration.

## 4. Settings integration

Insert a single UPI / Savings account section into existing Settings. Reuse the existing sheet/input/button/select/dialog components and feedback patterns. Show current recipient ID and preferred app, with actions Add, Edit, Remove and change preferred app. Optional enabled switch may temporarily turn off handoff while retaining configuration, if consistent with existing settings.

- Add/edit validates and saves explicit user input.
- Remove clears saved recipient/name/app preference and disables handoff. Use the existing appropriate confirmation pattern for deletion; retain savings history.
- Changing destination or preferred app affects only future deliberate taps. No retroactive changes, hidden payees, hardcoded recipient or sample ID in production.
- Avoid exposing UPI ID in notifications, widgets, Insights labels, logs or screenshots unnecessarily. Keep it in private existing local preferences.
- Add optional UPI configuration to existing schema using backward-compatible defaults. Keep all ledger entries and other settings. Exclude recipient/app settings from portable exports unless the user explicitly opts in; on restore never silently replace an existing destination from a backup. No new permissions or network requests for storage.

## 5. Validation and native Android implementation

Use a typed Capacitor plugin registered locally with the actual MainActivity and a typed TS wrapper. Example interface (adapt naming to project):

    listUpiApps(): Promise<{ apps: Array<{ packageName: string; label: string }> }>
    openUpiPayment({
      vpa: string;
      recipientName?: string;
      amount: number;
      preferredPackage?: string;
    }): Promise<{ launched: boolean; reason?: string }>

The return value describes only whether the Android handoff could be started, never bank transaction status.

Validation:
- Trim leading/trailing whitespace on entry. Preserve the VPA exactly apart from explicitly stated normalization, and never guess or silently alter its handle.
- Reject blank, internal whitespace/control characters, multiple @ signs, empty local or handle parts, URI delimiter/injection characters, and unreasonable lengths. Accept legitimate numeric, alphabetic, dotted, hyphenated or underscored VPA parts as supported; do not restrict to known bank handles or phone-number format. Validate on both TypeScript and native boundary.
- Clearly distinguish local format checking from real bank/recipient verification. No offline regex can verify account ownership, existence, correct destination or payment capability. The external UPI app must display the actual recipient for the user to review. Do not advertise a bank-verified ID.
- Accept only the selected grid integer 1..365 (finite integer, no negative, decimal, NaN or cumulative total). Format as INR rupees using Locale.ROOT and two decimal places, e.g. 50.00; no paisa multiplication, commas or locale-dependent decimal separators.
- Encode every parameter safely. Build URI inside native Android using android.net.Uri.Builder. Never concatenate an unescaped recipient or amount into a URI, accept arbitrary intent URLs from JS, or use an arbitrary scheme.

Illustrative native URI construction (integrate with the actual plugin and validate inputs first):

    Uri.Builder builder = new Uri.Builder()
        .scheme("upi")
        .authority("pay")
        .appendQueryParameter("pa", validatedVpa)
        .appendQueryParameter("am", formattedAmount)
        .appendQueryParameter("cu", "INR")
        .appendQueryParameter("tn", "Save365 savings");
    // Set pn to the user-entered recipient label, or a neutral "Savings account"
    // label if needed by the selected app. The external bank resolves the real name.
    // Do not invent real merchant codes, bank details, UTRs or merchant IDs.
    Uri uri = builder.build();
    Intent intent = new Intent(Intent.ACTION_VIEW, uri);

Use Android ACTION_VIEW with this generic UPI URI. For a preferred installed app, use setPackage on the already validated compatible package. For Ask every time, use Intent.createChooser. Google Pay Android package is com.google.android.apps.nbu.paisa.user; do not assume it is installed or that every UPI app accepts personal VPA intents. Prefer querying compatible installed activities via PackageManager for ACTION_VIEW on upi://pay and deduplicating package results; render real package labels. Add narrowly scoped manifest <queries> for the UPI intent when needed for discovery/resolve checks. Do not request QUERY_ALL_PACKAGES.

Handle ActivityNotFoundException, SecurityException, invalid input, missing foreground Activity and plugin failure. Launch on the Android main thread when required. If a preferred app becomes unavailable, clearly offer the system chooser or manual mode; only fall back automatically if it is known that no previous external launch occurred. Never attempt another launch after one was accepted. If no handler exists, return a documented unavailable result, not a crash. Do not route to a browser or send the VPA/amount to a website. Personal P2P intents can be restricted, rejected or ignore prefill fields depending on bank/app and account type; do not fake merchant credentials to evade restrictions.

Google's official docs describe generic UPI handoff and verified-merchant prerequisites for commercial payment integration. This app is a personal manual tracker with optional handoff, not verified merchant payment processing. Review these references if needed:
- https://developers.google.com/pay/india/api/android/in-app-payments
- https://developers.google.com/pay/india/api/android/overview
- https://capacitorjs.com/docs/v8/android/custom-code
- https://developer.android.com/training/package-visibility/use-cases
- https://developer.android.com/reference/android/net/Uri.Builder

## 6. Reliable tap orchestration and UI preservation

Locate the existing amount-click handler and reuse the established ledger mutation rather than writing a duplicate ledger. Do not alter the financial calculations. Integrate handoff only at the deliberate unmarked-grid-tap entry point, not a generic effect observing ledger changes.

Pseudocode:

    onAvailableAmountTap(amount):
        if !hydrated || invalid || alreadyMarked || interactionLocked: return
        acquire per-interaction lock synchronously
        snapshot current recipient and preferred app
        try:
            result = await existingMarkAmount(amount)   // one durable entry
            if !result.created: return
            trigger existing completion feedback exactly once
            if snapshot has enabled valid recipient AND native Android:
                invoke native openUpiPayment with snapshot + exact selected amount
                handle launch success or failure as handoff status only
        finally:
            release/clear lock safely at the appropriate lifecycle point

React state updates alone are insufficient for double-tap protection. Use a synchronous ref/mutex or existing serialized transaction service to guard repeated pointer/click events, concurrent taps, native bridge callbacks and app pause/resume. Avoid queued launches when the app leaves foreground, and keep one active handoff at a time. A deliberate new gesture after returning can start a new handoff for a different unmarked amount. Do not replay handoffs on launch/resume, notification navigation, widget refresh, undo, import, restore, route changes or retries of an uncertain launch.

Marking and opening are one user action, with no payment confirmation round trip. Persist before native launch so the mark survives process death and the intent cannot launch if the ledger write fails. Do not use arbitrary delays to show an animation before opening. Existing animation should settle properly when returning; preserve scroll position and both tabs' state. Do not suppress UI feedback or block the main thread.

If launch is definitively unavailable/failed AFTER local marking, keep the local mark and show a short honest message on the existing toast/snackbar (e.g. "₹50 marked. Couldn't open UPI app. Undo"). If external chooser is cancelled or payment fails, the mark stays according to the user's requested behavior; allow later removal from the existing detail action. Do not send a fake success status, auto-mark another amount or automatically retry a transfer. If Preferences write fails, keep existing failure/rollback behavior and do not launch UPI. Web preview remains manual-only and should not throw for unavailable native methods.

Do not collect or store UPI PIN, OTP, bank credentials, full payment response, SMS, bank balance, transaction history or payment-provider secrets. Never print real VPA/URI in production logs; never commit private configuration.

## 7. Verify and deliver

Keep scope small. Add targeted unit tests for validation, URI parameters and click orchestration; use the existing test tooling. Test with fictional VPAs and simulated native responses only in automated tests. Do not initiate any real money transfer in testing.

Acceptance:
- First launch/upgrade offers optional setup once; Skip and remove preserve original manual mode.
- Valid input persists after restart; malformed input cannot be stored/launched; edit uses updated exact recipient only on future taps.
- Tap 50: exactly one ledger change, one UPI handoff, amount 50.00 INR; 365 → 365.00 INR; no cumulative amount or date-derived amount.
- Rapid double-tap/scroll/swipe/already marked square cannot cause duplicate mark or UPI launch.
- Payment app chooser and selected installed package work; missing/uninstalled app handled gracefully. Launch never silently goes to a different recipient.
- Failed local write prevents handoff. Failed launch leaves the manual mark with clear feedback. Cancellation/return/pending neither double-counts nor changes mark.
- Existing animation, bottom navigation, Insights totals, widget refresh, reminders, backup and manual marking behavior remain intact. Undo/removal does not refund money or launch UPI.
- Browser fallback and Android lifecycle are safe. Verify cold/warm return, app pause/resume, rotation, process restoration and chosen app behavior as feasible.
- Distinguish automated verification and actual on-device UPI-app handoff tests. Do not claim verified payment functionality. Real app compatibility can be checked by opening the prefilled payment review and cancelling before authorization.

Run existing lint, tests, production build, Capacitor sync and the Android Gradle build or existing GitHub Actions workflow. Reuse current Gradle/Node/Capacitor versions, signing setup and workflow. Do not change application ID or unrelated components. No new signing secrets or keys in Git.

If the user has authorized repository updates, commit only the focused feature and tests, push to existing branch/workflow, monitor the exact Actions run, resolve the relevant build errors and return the actual APK artifact name and verified workflow link. Otherwise provide the verified local build path and commit-ready changes. Clearly report what was tested, any device compatibility limitation, and what remains. Do not publish a fake or obsolete APK.

Implement now. Preserve the existing app experience, make the smallest reliable change, and ensure a tap instantly records the selected amount and opens the chosen UPI app without a second confirmation inside Save365.
