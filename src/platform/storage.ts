import { Preferences } from '@capacitor/preferences'
import {
  createDefaultLedger,
  LEDGER_KEY,
  type LedgerV1,
  parseLedgerJson,
  PREFERENCES_GROUP,
} from '@/domain/ledger'

let configured = false

async function ensureConfigured(): Promise<void> {
  if (configured) return
  await Preferences.configure({ group: PREFERENCES_GROUP })
  configured = true
}

export type LoadLedgerResult =
  | { status: 'ready'; ledger: LedgerV1; isNew: boolean }
  | { status: 'corrupt'; error: string; rawLength: number }
  | { status: 'error'; error: string }

export async function loadLedger(): Promise<LoadLedgerResult> {
  try {
    await ensureConfigured()
    const { value } = await Preferences.get({ key: LEDGER_KEY })
    if (value === null || value === '') {
      return { status: 'ready', ledger: createDefaultLedger(), isNew: true }
    }
    const parsed = parseLedgerJson(value)
    if (!parsed.ok) {
      return {
        status: 'corrupt',
        error: parsed.error,
        rawLength: value.length,
      }
    }
    return { status: 'ready', ledger: parsed.value, isNew: false }
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to read saved data.',
    }
  }
}

export async function persistLedger(ledger: LedgerV1): Promise<void> {
  await ensureConfigured()
  await Preferences.set({
    key: LEDGER_KEY,
    value: JSON.stringify(ledger),
  })
}

