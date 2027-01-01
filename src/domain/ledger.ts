import { BLOCK_COUNT, isValidAmount, TARGET } from './amounts'
import {
  getLocalDateString,
  isValidIsoTimestamp,
  isValidLocalDate,
  toCivilDayNumber,
} from './dates'
import {
  createDefaultUpiConfig,
  normalizeUpiConfig,
  type UpiConfig,
} from './upi'

export const PREFERENCES_GROUP = 'Save365'
export const LEDGER_KEY = 'ledger.v1'
export const SCHEMA_VERSION = 1
export const DEFAULT_REMINDER_TIME = '08:00'
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024

export type ThemeMode = 'system' | 'light' | 'dark'

export interface LedgerEntry {
  /** UTC ISO timestamp when recorded */
  savedAt: string
  /** Local YYYY-MM-DD calendar date when recorded */
  localDate: string
}

export interface LedgerSettings {
  theme: ThemeMode
  haptics: boolean
  reminderEnabled: boolean
  reminderTime: string
  hideWidgetTotal: boolean
  upi?: UpiConfig
}

export interface LedgerV1 {
  version: 1
  entries: Record<string, LedgerEntry>
  settings: LedgerSettings
}

export interface BackupEntry {
  amount: number
  savedAt: string
  localDate: string
}

export interface BackupDocumentV1 {
  app: 'Save365'
  version: 1
  exportedAt: string
  entries: BackupEntry[]
  settings: LedgerSettings
}

export interface MonthTotal {
  /** YYYY-MM */
  yearMonth: string
  total: number
  blocks: number
}

export interface HistoryItem {
  amount: number
  savedAt: string
  localDate: string
}

export interface LedgerStats {
  totalSaved: number
  remainingAmount: number
  amountProgress: number
  completedCount: number
  remainingBlocks: number
  blockProgress: number
  activeDays: number
  currentStreak: number
  longestStreak: number
  thisMonthTotal: number
  thisMonthBlocks: number
  thisMonthKey: string
  monthlyTotals: MonthTotal[]
  history: HistoryItem[]
  isComplete: boolean
  hasSavedToday: boolean
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isValidReminderTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value)
}

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function createDefaultSettings(): LedgerSettings {
  return {
    theme: 'light',
    haptics: true,
    reminderEnabled: true,
    reminderTime: DEFAULT_REMINDER_TIME,
    hideWidgetTotal: false,
    upi: createDefaultUpiConfig(),
  }
}

export function createDefaultLedger(): LedgerV1 {
  return {
    version: SCHEMA_VERSION,
    entries: {},
    settings: createDefaultSettings(),
  }
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; code: 'INVALID_JSON' | 'UNKNOWN_VERSION' | 'INVALID_SCHEMA' | 'TOO_LARGE' }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeSettings(raw: unknown): LedgerSettings | null {
  if (!isRecord(raw)) return null
  const defaults = createDefaultSettings()
  const theme = raw.theme === undefined ? defaults.theme : raw.theme
  const haptics = raw.haptics === undefined ? defaults.haptics : raw.haptics
  const reminderEnabled =
    raw.reminderEnabled === undefined
      ? defaults.reminderEnabled
      : raw.reminderEnabled
  const reminderTime =
    raw.reminderTime === undefined ? defaults.reminderTime : raw.reminderTime
  const hideWidgetTotal =
    raw.hideWidgetTotal === undefined
      ? defaults.hideWidgetTotal
      : raw.hideWidgetTotal

  if (!isValidThemeMode(theme)) return null
  if (typeof haptics !== 'boolean') return null
  if (typeof reminderEnabled !== 'boolean') return null
  if (!isValidReminderTime(reminderTime)) return null
  if (typeof hideWidgetTotal !== 'boolean') return null

  const upi =
    raw.upi === undefined ? createDefaultUpiConfig() : normalizeUpiConfig(raw.upi)
  if (!upi) return null

  return {
    theme,
    haptics,
    reminderEnabled,
    reminderTime,
    hideWidgetTotal,
    upi,
  }
}

export function parseCanonicalAmountKey(key: string): number | null {
  if (!/^[1-9]\d{0,3}$/.test(key)) return null
  const amount = Number(key)
  return isValidAmount(amount) ? amount : null
}

export function validateLedgerDocument(raw: unknown): ValidationResult<LedgerV1> {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Stored ledger is not an object.', code: 'INVALID_SCHEMA' }
  }
  if (raw.version !== SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported ledger version: ${String(raw.version)}.`,
      code: 'UNKNOWN_VERSION',
    }
  }
  if (!isRecord(raw.entries)) {
    return { ok: false, error: 'Ledger entries must be an object.', code: 'INVALID_SCHEMA' }
  }
  const settings = raw.settings === undefined ? createDefaultSettings() : normalizeSettings(raw.settings)
  if (!settings) {
    return { ok: false, error: 'Ledger settings are invalid.', code: 'INVALID_SCHEMA' }
  }

  const normalizedEntries: Record<string, LedgerEntry> = {}
  for (const [key, val] of Object.entries(raw.entries)) {
    const amount = parseCanonicalAmountKey(key)
    if (amount === null) {
      return { ok: false, error: `Invalid amount key: ${key}.`, code: 'INVALID_SCHEMA' }
    }
    if (!isRecord(val)) {
      return { ok: false, error: `Invalid entry for ₹${amount}.`, code: 'INVALID_SCHEMA' }
    }
    if (!isValidIsoTimestamp(val.savedAt) || !isValidLocalDate(val.localDate)) {
      return { ok: false, error: `Invalid date metadata for ₹${amount}.`, code: 'INVALID_SCHEMA' }
    }
    normalizedEntries[String(amount)] = {
      savedAt: val.savedAt,
      localDate: val.localDate,
    }
  }

  return {
    ok: true,
    value: {
      version: SCHEMA_VERSION,
      entries: normalizedEntries,
      settings,
    },
  }
}

export function parseLedgerJson(rawJson: string): ValidationResult<LedgerV1> {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { ok: false, error: 'Stored data is not valid JSON.', code: 'INVALID_JSON' }
  }
  return validateLedgerDocument(parsed)
}

export interface AddEntryResult {
  ledger: LedgerV1
  added: boolean
  entry: LedgerEntry | null
}

export function addEntry(
  ledger: LedgerV1,
  amount: number,
  now: Date = new Date(),
): AddEntryResult {
  if (!isValidAmount(amount)) {
    return { ledger, added: false, entry: null }
  }
  const key = String(amount)
  if (Object.prototype.hasOwnProperty.call(ledger.entries, key)) {
    return { ledger, added: false, entry: null }
  }
  const entry: LedgerEntry = {
    savedAt: now.toISOString(),
    localDate: getLocalDateString(now),
  }
  return {
    added: true,
    entry,
    ledger: {
      ...ledger,
      entries: {
        ...ledger.entries,
        [key]: entry,
      },
    },
  }
}

export interface RemoveEntryResult {
  ledger: LedgerV1
  removed: boolean
}

/**
 * Removes an entry only if it exists and (when expectedSavedAt is provided)
 * matches the exact saved record. This guarantees Undo never deletes a later re-added block.
 */
export function removeEntry(
  ledger: LedgerV1,
  amount: number,
  expectedSavedAt?: string,
): RemoveEntryResult {
  if (!isValidAmount(amount)) {
    return { ledger, removed: false }
  }
  const key = String(amount)
  const existing = ledger.entries[key]
  if (!existing) {
    return { ledger, removed: false }
  }
  if (expectedSavedAt !== undefined && existing.savedAt !== expectedSavedAt) {
    return { ledger, removed: false }
  }
  const nextEntries = { ...ledger.entries }
  delete nextEntries[key]
  return {
    removed: true,
    ledger: {
      ...ledger,
      entries: nextEntries,
    },
  }
}

export function updateSettings(
  ledger: LedgerV1,
  patch: Partial<LedgerSettings>,
): LedgerV1 {
  const candidate = { ...ledger.settings, ...patch }
  const normalized = normalizeSettings(candidate)
  if (!normalized) {
    throw new Error('Invalid settings update')
  }
  return {
    ...ledger,
    settings: normalized,
  }
}

export function resetEntries(ledger: LedgerV1): LedgerV1 {
  return {
    ...ledger,
    entries: {},
  }
}

export function computeStats(
  ledger: LedgerV1,
  todayLocalDate: string = getLocalDateString(),
): LedgerStats {
  const history: HistoryItem[] = []
  let totalSaved = 0
  const dateSet = new Set<string>()
  const monthMap = new Map<string, { total: number; blocks: number }>()

  for (const [key, entry] of Object.entries(ledger.entries)) {
    const amount = parseCanonicalAmountKey(key)
    if (amount === null) continue
    totalSaved += amount
    dateSet.add(entry.localDate)
    history.push({
      amount,
      savedAt: entry.savedAt,
      localDate: entry.localDate,
    })

    const ym = entry.localDate.slice(0, 7)
    const prev = monthMap.get(ym) ?? { total: 0, blocks: 0 }
    monthMap.set(ym, { total: prev.total + amount, blocks: prev.blocks + 1 })
  }

  history.sort((a, b) => {
    const dateCmp = b.localDate.localeCompare(a.localDate)
    if (dateCmp !== 0) return dateCmp
    const timeDiff = Date.parse(b.savedAt) - Date.parse(a.savedAt)
    if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff
    return b.amount - a.amount
  })

  const completedCount = history.length
  const remainingBlocks = BLOCK_COUNT - completedCount
  const remainingAmount = TARGET - totalSaved
  const amountProgress = TARGET === 0 ? 0 : totalSaved / TARGET
  const blockProgress = completedCount / BLOCK_COUNT

  const sortedDayNumbers = Array.from(dateSet)
    .map(toCivilDayNumber)
    .sort((a, b) => a - b)

  let longestStreak = 0
  let running = 0
  for (let i = 0; i < sortedDayNumbers.length; i++) {
    if (i > 0 && sortedDayNumbers[i] === sortedDayNumbers[i - 1] + 1) {
      running += 1
    } else {
      running = 1
    }
    if (running > longestStreak) longestStreak = running
  }

  const todayNum = toCivilDayNumber(todayLocalDate)
  const dayNumSet = new Set(sortedDayNumbers)
  const hasSavedToday = dayNumSet.has(todayNum)

  let currentStreak = 0
  let cursor: number | null = null
  if (dayNumSet.has(todayNum)) {
    cursor = todayNum
  } else if (dayNumSet.has(todayNum - 1)) {
    cursor = todayNum - 1
  }
  while (cursor !== null && dayNumSet.has(cursor)) {
    currentStreak += 1
    cursor -= 1
  }

  const monthlyTotals: MonthTotal[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([yearMonth, v]) => ({
      yearMonth,
      total: v.total,
      blocks: v.blocks,
    }))

  const thisMonthKey = todayLocalDate.slice(0, 7)
  const thisMonth = monthMap.get(thisMonthKey) ?? { total: 0, blocks: 0 }

  return {
    totalSaved,
    remainingAmount,
    amountProgress,
    completedCount,
    remainingBlocks,
    blockProgress,
    activeDays: sortedDayNumbers.length,
    currentStreak,
    longestStreak,
    thisMonthTotal: thisMonth.total,
    thisMonthBlocks: thisMonth.blocks,
    thisMonthKey,
    monthlyTotals,
    history,
    isComplete: completedCount === BLOCK_COUNT,
    hasSavedToday,
  }
}

export function serializeBackupJson(
  ledger: LedgerV1,
  exportedAt: Date = new Date(),
  options?: { includeUpi?: boolean },
): string {
  const entries: BackupEntry[] = Object.entries(ledger.entries)
    .map(([key, entry]) => ({
      amount: Number(key),
      savedAt: entry.savedAt,
      localDate: entry.localDate,
    }))
    .sort((a, b) => a.amount - b.amount)

  const portableSettings: LedgerSettings = {
    theme: ledger.settings.theme,
    haptics: ledger.settings.haptics,
    reminderEnabled: ledger.settings.reminderEnabled,
    reminderTime: ledger.settings.reminderTime,
    hideWidgetTotal: ledger.settings.hideWidgetTotal,
    ...(options?.includeUpi && ledger.settings.upi
      ? { upi: { ...ledger.settings.upi } }
      : {}),
  }

  const doc: BackupDocumentV1 = {
    app: 'Save365',
    version: SCHEMA_VERSION,
    exportedAt: exportedAt.toISOString(),
    entries,
    settings: portableSettings,
  }
  return JSON.stringify(doc, null, 2)
}

export interface ParsedBackupPreview {
  ledger: LedgerV1
  entryCount: number
  totalAmount: number
  exportedAt: string | null
}

export function parseBackupJson(rawJson: string): ValidationResult<ParsedBackupPreview> {
  if (rawJson.length > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: 'Backup file is too large (max 2 MB).',
      code: 'TOO_LARGE',
    }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return {
      ok: false,
      error: 'Backup file is not valid JSON.',
      code: 'INVALID_JSON',
    }
  }
  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'Backup file must contain a JSON object.',
      code: 'INVALID_SCHEMA',
    }
  }
  if (parsed.version !== SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup version: ${String(parsed.version)}.`,
      code: 'UNKNOWN_VERSION',
    }
  }
  if (parsed.app !== undefined && parsed.app !== 'Save365') {
    return {
      ok: false,
      error: 'Backup file does not belong to Save365.',
      code: 'INVALID_SCHEMA',
    }
  }
  if (!Array.isArray(parsed.entries)) {
    return {
      ok: false,
      error: 'Backup entries must be an array.',
      code: 'INVALID_SCHEMA',
    }
  }

  const settings =
    parsed.settings === undefined
      ? createDefaultSettings()
      : normalizeSettings(parsed.settings)
  if (!settings) {
    return {
      ok: false,
      error: 'Backup settings are invalid.',
      code: 'INVALID_SCHEMA',
    }
  }

  const seen = new Set<number>()
  const entries: Record<string, LedgerEntry> = {}
  let totalAmount = 0

  for (const item of parsed.entries) {
    if (!isRecord(item)) {
      return { ok: false, error: 'Backup contains a malformed entry.', code: 'INVALID_SCHEMA' }
    }
    const { amount, savedAt, localDate } = item
    if (!isValidAmount(amount)) {
      return {
        ok: false,
        error: `Backup contains an invalid amount: ${String(amount)}.`,
        code: 'INVALID_SCHEMA',
      }
    }
    if (seen.has(amount)) {
      return {
        ok: false,
        error: `Backup contains duplicate amount ₹${amount}.`,
        code: 'INVALID_SCHEMA',
      }
    }
    if (!isValidIsoTimestamp(savedAt) || !isValidLocalDate(localDate)) {
      return {
        ok: false,
        error: `Backup contains invalid date metadata for ₹${amount}.`,
        code: 'INVALID_SCHEMA',
      }
    }
    seen.add(amount)
    totalAmount += amount
    entries[String(amount)] = { savedAt, localDate }
  }

  const exportedAt = isValidIsoTimestamp(parsed.exportedAt)
    ? parsed.exportedAt
    : null

  return {
    ok: true,
    value: {
      ledger: {
        version: SCHEMA_VERSION,
        entries,
        settings,
      },
      entryCount: seen.size,
      totalAmount,
      exportedAt,
    },
  }
}

