import {
  formatUpiAmount,
  isValidAndroidPackageName,
  normalizeRecipientName,
  validateUpiId,
} from '@/domain/upi'
import {
  isNativeAndroid,
  type OpenUpiPaymentOptions,
  type OpenUpiPaymentResult,
  Save365Native,
  type UpiAppInfo,
} from './nativeBridge'

export type { OpenUpiPaymentOptions, OpenUpiPaymentResult, UpiAppInfo }

/**
 * Lists installed Android apps capable of handling upi://pay intents.
 * Returns an empty list safely on web previews or errors.
 */
export async function listInstalledUpiApps(): Promise<UpiAppInfo[]> {
  if (!isNativeAndroid()) return []
  try {
    const result = await Save365Native.listUpiApps()
    if (!Array.isArray(result?.apps)) return []
    const seen = new Set<string>()
    const clean: UpiAppInfo[] = []
    for (const app of result.apps) {
      if (
        app &&
        isValidAndroidPackageName(app.packageName) &&
        typeof app.label === 'string' &&
        app.label.trim().length > 0 &&
        !seen.has(app.packageName)
      ) {
        seen.add(app.packageName)
        clean.push({
          packageName: app.packageName,
          label: app.label.trim(),
        })
      }
    }
    return clean.sort((a, b) => a.label.localeCompare(b.label))
  } catch {
    return []
  }
}

/**
 * Hands off a prefilled upi://pay intent to the user's preferred UPI app or chooser.
 * Returns only whether the handoff could be launched — never payment status.
 */
export async function openUpiPaymentHandoff(
  options: OpenUpiPaymentOptions,
): Promise<OpenUpiPaymentResult> {
  const checkedVpa = validateUpiId(options.vpa)
  if (!checkedVpa.ok) {
    return { launched: false, reason: 'INVALID_VPA' }
  }
  if (!formatUpiAmount(options.amount)) {
    return { launched: false, reason: 'INVALID_AMOUNT' }
  }
  if (
    options.preferredPackage !== undefined &&
    !isValidAndroidPackageName(options.preferredPackage)
  ) {
    return { launched: false, reason: 'INVALID_PACKAGE' }
  }

  if (!isNativeAndroid()) {
    return { launched: false, reason: 'WEB_UNSUPPORTED' }
  }

  const recipientName = normalizeRecipientName(options.recipientName ?? '')
  try {
    const result = await Save365Native.openUpiPayment({
      vpa: checkedVpa.value,
      amount: options.amount,
      ...(recipientName ? { recipientName } : {}),
      ...(options.preferredPackage
        ? { preferredPackage: options.preferredPackage }
        : {}),
    })
    return {
      launched: Boolean(result?.launched),
      reason: result?.reason,
    }
  } catch {
    return { launched: false, reason: 'LAUNCH_ERROR' }
  }
}
