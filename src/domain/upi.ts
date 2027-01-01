import { isValidAmount } from './amounts'

export const MAX_VPA_LENGTH = 100
export const MAX_RECIPIENT_NAME_LENGTH = 60
export const MAX_QR_IMAGE_BYTES = 2 * 1024 * 1024

export type UpiHandoffMode = 'qr-share' | 'direct-link'

export interface UpiConfig {
  /** Exact trimmed recipient VPA (e.g. savings@bank), or null when not configured */
  vpa: string | null
  /** Optional user-entered destination label (UI display only — never sent in minimal UPI URI) */
  recipientName: string
  /** Preferred installed Android package name, or null for "Ask every time" */
  preferredPackage: string | null
  /** Optional display label for the preferred app */
  preferredAppLabel: string | null
  /** Whether the user uploaded a personal QR image to private app storage */
  qrSaved: boolean
  /** Payment handoff strategy: 'qr-share' (default, best for Paytm/GPay) or 'direct-link' */
  handoffMode: UpiHandoffMode
  /** When false, pauses handoff while retaining saved UPI configuration */
  enabled: boolean
  /** Persisted after user completes or skips first-launch optional setup */
  onboardingCompleted: boolean
}

export interface UpiValidationResult {
  ok: boolean
  value: string
  error?: string
}

const LOCAL_PART_RE = /^[A-Za-z0-9._-]{1,64}$/
const HANDLE_PART_RE = /^[A-Za-z0-9][A-Za-z0-9.-]{0,38}[A-Za-z0-9]$/
const PACKAGE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/
const FORBIDDEN_DELIMITERS_RE = /[?#&=/\\:;,<>"'`%]/

function hasWhitespaceOrControl(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 0x20 || code === 0x7f || /\s/.test(value[i])) {
      return true
    }
  }
  return false
}

export function createDefaultUpiConfig(): UpiConfig {
  return {
    vpa: null,
    recipientName: '',
    preferredPackage: null,
    preferredAppLabel: null,
    qrSaved: false,
    handoffMode: 'qr-share',
    enabled: false,
    onboardingCompleted: false,
  }
}

/**
 * Validates UPI ID (VPA) syntax locally.
 * Note: offline validation checks format only; it cannot verify account ownership,
 * existence, or payment capability. The external UPI app shows the real recipient.
 */
export function validateUpiId(raw: string): UpiValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, value: '', error: 'Enter a valid UPI ID.' }
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: false, value: '', error: 'Enter a savings account UPI ID.' }
  }
  if (trimmed.length > MAX_VPA_LENGTH) {
    return { ok: false, value: trimmed, error: 'UPI ID is too long.' }
  }
  if (hasWhitespaceOrControl(trimmed) || FORBIDDEN_DELIMITERS_RE.test(trimmed)) {
    return {
      ok: false,
      value: trimmed,
      error: 'UPI ID cannot contain spaces or special URI characters.',
    }
  }
  const atIndex = trimmed.indexOf('@')
  if (atIndex === -1 || trimmed.indexOf('@', atIndex + 1) !== -1) {
    return {
      ok: false,
      value: trimmed,
      error: 'Include a single "@" between your ID and handle (e.g. name@bank).',
    }
  }
  const localPart = trimmed.slice(0, atIndex)
  const handlePart = trimmed.slice(atIndex + 1)
  if (!localPart) {
    return { ok: false, value: trimmed, error: 'Enter the part before "@".' }
  }
  if (!handlePart) {
    return { ok: false, value: trimmed, error: 'Enter the handle after "@".' }
  }
  if (!LOCAL_PART_RE.test(localPart)) {
    return {
      ok: false,
      value: trimmed,
      error: 'Use only letters, numbers, dots, hyphens, or underscores before "@".',
    }
  }
  if (!HANDLE_PART_RE.test(handlePart)) {
    return {
      ok: false,
      value: trimmed,
      error: 'Enter a valid handle after "@" (2–40 characters).',
    }
  }
  return { ok: true, value: trimmed }
}

export function normalizeRecipientName(raw: string): string {
  if (typeof raw !== 'string') return ''
  const chars: string[] = []
  for (const ch of raw) {
    const code = ch.charCodeAt(0)
    chars.push(code <= 0x1f || code === 0x7f ? ' ' : ch)
  }
  return chars.join('').replace(/\s+/g, ' ').trim().slice(0, MAX_RECIPIENT_NAME_LENGTH)
}

export function isValidAndroidPackageName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 150 &&
    PACKAGE_NAME_RE.test(value)
  )
}

/**
 * Formats an integer grid amount (20, 40, ..., 2000) as INR with two decimal places, e.g. "60.00".
 * Rejects decimals, zero, negative numbers, NaN, non-multiples of 20, or values above 2000.
 */
export function formatUpiAmount(amount: number): string | null {
  if (!isValidAmount(amount)) return null
  return `${amount}.00`
}

/**
 * Builds the minimal personal UPI URI containing ONLY pa, am, and cu=INR.
 * Intentionally omits pn (spoofable name) and tn (note) to reduce false
 * unverified-merchant / spam triggers in Paytm and Google Pay.
 */
export function buildMinimalUpiUri(params: {
  vpa: string
  amount: number
}): string | null {
  const checkedVpa = validateUpiId(params.vpa)
  if (!checkedVpa.ok) return null
  const formattedAmount = formatUpiAmount(params.amount)
  if (!formattedAmount) return null
  const query = new URLSearchParams({
    pa: checkedVpa.value,
    am: formattedAmount,
    cu: 'INR',
  })
  return `upi://pay?${query.toString()}`
}

export function normalizeUpiConfig(raw: unknown): UpiConfig | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  const defaults = createDefaultUpiConfig()

  let vpa: string | null = defaults.vpa
  if (obj.vpa !== undefined && obj.vpa !== null && obj.vpa !== '') {
    if (typeof obj.vpa !== 'string') return null
    const checked = validateUpiId(obj.vpa)
    if (!checked.ok) return null
    vpa = checked.value
  }

  let recipientName = defaults.recipientName
  if (obj.recipientName !== undefined) {
    if (typeof obj.recipientName !== 'string') return null
    recipientName = normalizeRecipientName(obj.recipientName)
  }

  let preferredPackage: string | null = defaults.preferredPackage
  if (obj.preferredPackage !== undefined && obj.preferredPackage !== null && obj.preferredPackage !== '') {
    if (!isValidAndroidPackageName(obj.preferredPackage)) return null
    preferredPackage = obj.preferredPackage
  }

  let preferredAppLabel: string | null = defaults.preferredAppLabel
  if (obj.preferredAppLabel !== undefined && obj.preferredAppLabel !== null && obj.preferredAppLabel !== '') {
    if (typeof obj.preferredAppLabel !== 'string') return null
    preferredAppLabel = normalizeRecipientName(obj.preferredAppLabel) || null
  }

  const qrSaved = obj.qrSaved === undefined ? defaults.qrSaved : obj.qrSaved
  if (typeof qrSaved !== 'boolean') return null

  const handoffMode =
    obj.handoffMode === undefined ? defaults.handoffMode : obj.handoffMode
  if (handoffMode !== 'qr-share' && handoffMode !== 'direct-link') return null

  const enabled = obj.enabled === undefined ? defaults.enabled : obj.enabled
  const onboardingCompleted =
    obj.onboardingCompleted === undefined
      ? defaults.onboardingCompleted
      : obj.onboardingCompleted

  if (typeof enabled !== 'boolean' || typeof onboardingCompleted !== 'boolean') {
    return null
  }

  return {
    vpa,
    recipientName,
    preferredPackage,
    preferredAppLabel,
    qrSaved,
    handoffMode,
    enabled: vpa !== null || qrSaved ? enabled : false,
    onboardingCompleted,
  }
}

export function shouldHandoffUpi(
  config: UpiConfig | undefined,
): config is UpiConfig {
  if (!config || !config.enabled) return false
  if (config.vpa && validateUpiId(config.vpa).ok) return true
  return config.handoffMode === 'qr-share' && config.qrSaved
}
