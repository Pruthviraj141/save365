import QRCode from 'qrcode'
import {
  buildMinimalUpiUri,
  formatUpiAmount,
  isValidAndroidPackageName,
  MAX_QR_IMAGE_BYTES,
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

const WEB_QR_KEY = 'Save365.qr.v1'
const ALLOWED_QR_MIME = new Set(['image/png', 'image/jpeg', 'image/webp'])

function dedupeAndSortApps(raw: unknown): UpiAppInfo[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const clean: UpiAppInfo[] = []
  for (const app of raw) {
    if (
      app &&
      typeof app === 'object' &&
      isValidAndroidPackageName((app as UpiAppInfo).packageName) &&
      typeof (app as UpiAppInfo).label === 'string' &&
      (app as UpiAppInfo).label.trim().length > 0 &&
      !seen.has((app as UpiAppInfo).packageName)
    ) {
      const pkg = (app as UpiAppInfo).packageName
      seen.add(pkg)
      clean.push({
        packageName: pkg,
        label: (app as UpiAppInfo).label.trim(),
      })
    }
  }
  return clean.sort((a, b) => a.label.localeCompare(b.label))
}

/**
 * Lists installed Android apps capable of receiving shared PNG QR images (Paytm, GPay, etc.)
 * or handling upi://pay intents. Safe on web previews.
 */
export async function listInstalledUpiApps(): Promise<UpiAppInfo[]> {
  if (!isNativeAndroid()) return []
  try {
    const [shareRes, upiRes] = await Promise.all([
      Save365Native.listUpiShareApps().catch(() => ({ apps: [] })),
      Save365Native.listUpiApps().catch(() => ({ apps: [] })),
    ])
    return dedupeAndSortApps([...(shareRes?.apps ?? []), ...(upiRes?.apps ?? [])])
  } catch {
    return []
  }
}

/**
 * Generates a crisp 640x640 high-contrast PNG QR code 100% offline for the
 * minimal personal UPI URI: upi://pay?pa=<vpa>&am=<amount>.00&cu=INR
 */
export async function generateDynamicUpiQrDataUrl(params: {
  vpa: string
  amount: number
}): Promise<string | null> {
  const uri = buildMinimalUpiUri(params)
  if (!uri) return null
  try {
    return await QRCode.toDataURL(uri, {
      errorCorrectionLevel: 'M',
      margin: 3,
      width: 640,
      color: {
        dark: '#1D1D1F',
        light: '#FFFFFF',
      },
    })
  } catch {
    return null
  }
}

/**
 * Validates an uploaded image file strictly (PNG/JPEG/WebP, <= 2 MB) and
 * re-encodes it onto an offscreen canvas as a clean PNG (strips EXIF/metadata
 * and blocks non-image payloads) before storing locally.
 */
export async function convertAndValidateQrFile(file: File): Promise<{
  ok: true
  dataUrl: string
  base64Png: string
} | {
  ok: false
  error: string
}> {
  if (!ALLOWED_QR_MIME.has(file.type)) {
    return { ok: false, error: 'Please choose a PNG, JPG, or WebP QR image.' }
  }
  if (file.size === 0 || file.size > MAX_QR_IMAGE_BYTES) {
    return { ok: false, error: 'QR image must be under 2 MB.' }
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const maxDim = 960
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve({ ok: false, error: 'Could not process image.' })
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/png')
        const prefix = 'data:image/png;base64,'
        if (!dataUrl.startsWith(prefix)) {
          resolve({ ok: false, error: 'Could not convert QR image.' })
          return
        }
        const base64Png = dataUrl.slice(prefix.length)
        resolve({ ok: true, dataUrl, base64Png })
      } catch {
        resolve({ ok: false, error: 'Could not read QR image.' })
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ ok: false, error: 'Selected file is not a valid image.' })
    }
    img.src = objectUrl
  })
}

export async function savePersonalQrImage(base64Png: string): Promise<boolean> {
  if (isNativeAndroid()) {
    try {
      const res = await Save365Native.saveUpiQrImage({ base64Png })
      return Boolean(res?.saved)
    } catch {
      return false
    }
  }
  try {
    localStorage.setItem(WEB_QR_KEY, `data:image/png;base64,${base64Png}`)
    return true
  } catch {
    return false
  }
}

export async function loadPersonalQrDataUrl(): Promise<string | null> {
  if (isNativeAndroid()) {
    try {
      const res = await Save365Native.getUpiQrImage()
      return res?.base64Png ? `data:image/png;base64,${res.base64Png}` : null
    } catch {
      return null
    }
  }
  try {
    return localStorage.getItem(WEB_QR_KEY)
  } catch {
    return null
  }
}

export async function deletePersonalQrImage(): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await Save365Native.deleteUpiQrImage()
    } catch {
      // Safe fallback
    }
    return
  }
  try {
    localStorage.removeItem(WEB_QR_KEY)
  } catch {
    // Safe fallback
  }
}

export async function copyAmountSilently(amount: number): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(String(amount))
    }
  } catch {
    // Never fail a save if clipboard is restricted
  }
}

/**
 * Generates a dynamic minimal pa/am/cu PNG QR and shares it directly to
 * Paytm / GPay / preferred app via Android ACTION_SEND (image/png).
 * Falls back cleanly to saved static QR if no VPA is set.
 */
export async function shareUpiQrHandoff(params: {
  vpa: string | null
  qrSaved: boolean
  amount: number
  preferredPackage?: string
}): Promise<OpenUpiPaymentResult> {
  if (!formatUpiAmount(params.amount)) {
    return { launched: false, reason: 'INVALID_AMOUNT' }
  }
  if (
    params.preferredPackage !== undefined &&
    !isValidAndroidPackageName(params.preferredPackage)
  ) {
    return { launched: false, reason: 'INVALID_PACKAGE' }
  }

  void copyAmountSilently(params.amount)

  if (!isNativeAndroid()) {
    return { launched: false, reason: 'WEB_UNSUPPORTED' }
  }

  let base64Png: string | undefined
  if (params.vpa && validateUpiId(params.vpa).ok) {
    const dataUrl = await generateDynamicUpiQrDataUrl({
      vpa: params.vpa,
      amount: params.amount,
    })
    const prefix = 'data:image/png;base64,'
    if (dataUrl?.startsWith(prefix)) {
      base64Png = dataUrl.slice(prefix.length)
    }
  }

  if (!base64Png && !params.qrSaved) {
    return { launched: false, reason: 'NO_QR_AVAILABLE' }
  }

  try {
    const result = await Save365Native.shareUpiQrImage({
      ...(base64Png ? { base64Png } : { useSavedQr: true }),
      amount: params.amount,
      ...(params.preferredPackage
        ? { preferredPackage: params.preferredPackage }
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

/**
 * Direct minimal upi://pay?pa=<vpa>&am=<amount>&cu=INR intent handoff.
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
  try {
    const result = await Save365Native.openUpiPayment({
      vpa: checkedVpa.value,
      amount: options.amount,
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
