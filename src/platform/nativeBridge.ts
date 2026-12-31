import { Capacitor, registerPlugin } from '@capacitor/core'

export type LaunchTab = 'challenge' | 'insights' | null

export interface ExportBackupResult {
  saved: boolean
  cancelled?: boolean
}

export interface ImportBackupResult {
  content: string | null
  cancelled?: boolean
}

export interface UpiAppInfo {
  packageName: string
  label: string
}

export interface OpenUpiPaymentOptions {
  vpa: string
  amount: number
  preferredPackage?: string
}

export interface ShareUpiQrOptions {
  base64Png?: string
  amount: number
  preferredPackage?: string
  useSavedQr?: boolean
}

export interface OpenUpiPaymentResult {
  launched: boolean
  reason?: string
}

export interface Save365NativePlugin {
  refreshWidgets(): Promise<void>
  setSystemBars(options: { dark: boolean; bgColor: string }): Promise<void>
  exportBackup(options: { filename: string; content: string }): Promise<ExportBackupResult>
  importBackup(): Promise<ImportBackupResult>
  consumeLaunchTab(): Promise<{ tab: LaunchTab }>
  openAppSettings(): Promise<void>
  listUpiApps(): Promise<{ apps: UpiAppInfo[] }>
  listUpiShareApps(): Promise<{ apps: UpiAppInfo[] }>
  openUpiPayment(options: OpenUpiPaymentOptions): Promise<OpenUpiPaymentResult>
  shareUpiQrImage(options: ShareUpiQrOptions): Promise<OpenUpiPaymentResult>
  saveUpiQrImage(options: { base64Png: string }): Promise<{ saved: boolean }>
  getUpiQrImage(): Promise<{ base64Png: string | null }>
  deleteUpiQrImage(): Promise<{ deleted: boolean }>
}

export const Save365Native = registerPlugin<Save365NativePlugin>('Save365Native')

export const isNativeAndroid = (): boolean =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

export async function refreshNativeWidgets(): Promise<void> {
  if (!isNativeAndroid()) return
  try {
    await Save365Native.refreshWidgets()
  } catch (err) {
    console.warn('Widget refresh failed', err)
  }
}

export async function syncSystemBars(dark: boolean, bgColor: string): Promise<void> {
  if (!isNativeAndroid()) return
  try {
    await Save365Native.setSystemBars({ dark, bgColor })
  } catch (err) {
    console.warn('System bar sync failed', err)
  }
}

export async function consumeLaunchTab(): Promise<LaunchTab> {
  if (!isNativeAndroid()) return null
  try {
    const result = await Save365Native.consumeLaunchTab()
    return result.tab === 'insights' || result.tab === 'challenge'
      ? result.tab
      : null
  } catch {
    return null
  }
}

export async function openNotificationSettings(): Promise<void> {
  if (!isNativeAndroid()) return
  try {
    await Save365Native.openAppSettings()
  } catch (err) {
    console.warn('Unable to open notification settings', err)
  }
}

export async function exportBackupDocument(
  filename: string,
  content: string,
): Promise<ExportBackupResult> {
  if (isNativeAndroid()) {
    return Save365Native.exportBackup({ filename, content })
  }
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
  return { saved: true }
}

export async function importBackupDocument(): Promise<ImportBackupResult> {
  if (isNativeAndroid()) {
    return Save365Native.importBackup()
  }
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    let settled = false

    const finish = (result: ImportBackupResult) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(result)
    }

    input.addEventListener('cancel', () => finish({ content: null, cancelled: true }))
    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) {
        finish({ content: null, cancelled: true })
        return
      }
      if (file.size > 2 * 1024 * 1024) {
        finish({ content: 'x'.repeat(2 * 1024 * 1024 + 1), cancelled: false })
        return
      }
      try {
        const text = await file.text()
        finish({ content: text, cancelled: false })
      } catch {
        finish({ content: null, cancelled: true })
      }
    })
    input.click()
  })
}

