import { describe, expect, it } from 'vitest'
import { AMOUNTS, formatINR, TARGET } from './amounts'
import {
  addCalendarDays,
  diffCalendarDays,
  isValidLocalDate,
} from './dates'
import {
  addEntry,
  computeStats,
  createDefaultLedger,
  parseBackupJson,
  parseLedgerJson,
  removeEntry,
  resetEntries,
  serializeBackupJson,
  updateSettings,
} from './ledger'

describe('Save365 domain ledger', () => {
  it('starts fresh with 100 unique amounts and ₹0 saved', () => {
    const ledger = createDefaultLedger()
    const stats = computeStats(ledger, '2026-05-10')
    expect(AMOUNTS).toHaveLength(100)
    expect(new Set(AMOUNTS).size).toBe(100)
    expect(TARGET).toBe(101000)
    expect(stats.totalSaved).toBe(0)
    expect(stats.remainingAmount).toBe(101000)
    expect(stats.completedCount).toBe(0)
    expect(stats.remainingBlocks).toBe(100)
    expect(stats.activeDays).toBe(0)
    expect(stats.currentStreak).toBe(0)
    expect(stats.longestStreak).toBe(0)
    expect(formatINR(101000)).toBe('₹1,01,000')
  })

  it('allows saving ₹2000 first with no prerequisite', () => {
    const ledger = createDefaultLedger()
    const result = addEntry(ledger, 2000, new Date('2026-05-10T09:30:00Z'))
    expect(result.added).toBe(true)
    const stats = computeStats(result.ledger, result.entry!.localDate)
    expect(stats.totalSaved).toBe(2000)
    expect(stats.completedCount).toBe(1)
    expect(stats.remainingAmount).toBe(99000)
    expect(stats.activeDays).toBe(1)
  })

  it('tracks ₹60 + ₹40 on separate dates vs same date accurately', () => {
    let separate = createDefaultLedger()
    separate.entries['60'] = {
      savedAt: '2026-05-10T08:00:00.000Z',
      localDate: '2026-05-10',
    }
    separate.entries['40'] = {
      savedAt: '2026-05-11T08:00:00.000Z',
      localDate: '2026-05-11',
    }
    const sepStats = computeStats(separate, '2026-05-11')
    expect(sepStats.totalSaved).toBe(100)
    expect(sepStats.completedCount).toBe(2)
    expect(sepStats.remainingBlocks).toBe(98)
    expect(sepStats.activeDays).toBe(2)
    expect(sepStats.currentStreak).toBe(2)

    separate = createDefaultLedger()
    separate.entries['60'] = {
      savedAt: '2026-05-11T08:00:00.000Z',
      localDate: '2026-05-11',
    }
    separate.entries['40'] = {
      savedAt: '2026-05-11T09:00:00.000Z',
      localDate: '2026-05-11',
    }
    const sameStats = computeStats(separate, '2026-05-11')
    expect(sameStats.totalSaved).toBe(100)
    expect(sameStats.completedCount).toBe(2)
    expect(sameStats.activeDays).toBe(1)
    expect(sameStats.currentStreak).toBe(1)
  })

  it('prevents duplicate saves and makes Undo target exact saved record', () => {
    const t1 = new Date('2026-05-10T08:00:00.000Z')
    const t2 = new Date('2026-05-10T10:00:00.000Z')
    const first = addEntry(createDefaultLedger(), 100, t1)
    expect(first.added).toBe(true)

    const duplicate = addEntry(first.ledger, 100, t2)
    expect(duplicate.added).toBe(false)
    expect(duplicate.ledger).toBe(first.ledger)

    // Remove and re-add ₹100, then verify old Undo token cannot remove the new record
    const removed = removeEntry(first.ledger, 100, first.entry!.savedAt)
    expect(removed.removed).toBe(true)
    const reAdded = addEntry(removed.ledger, 100, t2)
    expect(reAdded.added).toBe(true)

    const staleUndo = removeEntry(reAdded.ledger, 100, first.entry!.savedAt)
    expect(staleUndo.removed).toBe(false)
    expect(staleUndo.ledger.entries['100']?.savedAt).toBe(t2.toISOString())
  })

  it('calculates full completion, missing ₹20, and removing ₹2000 accurately', () => {
    const ledger = createDefaultLedger()
    for (const amount of AMOUNTS) {
      ledger.entries[String(amount)] = {
        savedAt: '2026-05-10T08:00:00.000Z',
        localDate: '2026-05-10',
      }
    }
    const full = computeStats(ledger, '2026-05-10')
    expect(full.totalSaved).toBe(101000)
    expect(full.remainingAmount).toBe(0)
    expect(full.completedCount).toBe(100)
    expect(full.isComplete).toBe(true)
    expect(full.amountProgress).toBe(1)
    expect(full.blockProgress).toBe(1)

    const minus20 = removeEntry(ledger, 20).ledger
    const minus20Stats = computeStats(minus20, '2026-05-10')
    expect(minus20Stats.totalSaved).toBe(100980)
    expect(minus20Stats.completedCount).toBe(99)
    expect(minus20Stats.isComplete).toBe(false)
    expect(minus20Stats.amountProgress).not.toBe(minus20Stats.blockProgress)

    const minus2000 = removeEntry(ledger, 2000).ledger
    expect(computeStats(minus2000, '2026-05-10').totalSaved).toBe(99000)
  })

  it('handles leap dates, year boundaries, and streak gaps accurately', () => {
    expect(isValidLocalDate('2024-02-29')).toBe(true)
    expect(isValidLocalDate('2025-02-29')).toBe(false)
    expect(addCalendarDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addCalendarDays('2024-02-29', 1)).toBe('2024-03-01')
    expect(addCalendarDays('2025-12-31', 1)).toBe('2026-01-01')
    expect(diffCalendarDays('2024-02-28', '2024-03-01')).toBe(2)

    const ledger = createDefaultLedger()
    const dates = ['2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02']
    dates.forEach((d, i) => {
      ledger.entries[String((i + 1) * 20)] = {
        savedAt: `${d}T08:00:00.000Z`,
        localDate: d,
      }
    })
    // Streak ending today
    expect(computeStats(ledger, '2024-03-02').currentStreak).toBe(4)
    expect(computeStats(ledger, '2024-03-02').longestStreak).toBe(4)
    // Streak ending yesterday still counts
    expect(computeStats(ledger, '2024-03-03').currentStreak).toBe(4)
    // Gap older than yesterday drops current streak to 0 while keeping longest
    expect(computeStats(ledger, '2024-03-04').currentStreak).toBe(0)
    expect(computeStats(ledger, '2024-03-04').longestStreak).toBe(4)
  })

  it('rejects unknown stored versions and invalid backup imports safely', () => {
    const unknown = parseLedgerJson(JSON.stringify({ version: 2, entries: {} }))
    expect(unknown.ok).toBe(false)
    if (!unknown.ok) expect(unknown.code).toBe('UNKNOWN_VERSION')

    const ledger = updateSettings(createDefaultLedger(), {
      theme: 'dark',
      hideWidgetTotal: true,
    })
    const withEntry = addEntry(ledger, 1200, new Date('2026-06-01T08:00:00Z')).ledger
    const backupText = serializeBackupJson(withEntry)
    const parsed = parseBackupJson(backupText)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.value.entryCount).toBe(1)
      expect(parsed.value.totalAmount).toBe(1200)
      expect(parsed.value.ledger.settings.theme).toBe('dark')
      expect(parsed.value.ledger.settings.hideWidgetTotal).toBe(true)
    }

    // Duplicate amount rejected
    const dup = parseBackupJson(
      JSON.stringify({
        app: 'Save365',
        version: 1,
        entries: [
          { amount: 60, savedAt: '2026-06-01T08:00:00Z', localDate: '2026-06-01' },
          { amount: 60, savedAt: '2026-06-02T08:00:00Z', localDate: '2026-06-02' },
        ],
      }),
    )
    expect(dup.ok).toBe(false)

    // Non-multiple or out-of-range amount rejected
    const badRange = parseBackupJson(
      JSON.stringify({
        app: 'Save365',
        version: 1,
        entries: [
          { amount: 2020, savedAt: '2026-06-01T08:00:00Z', localDate: '2026-06-01' },
        ],
      }),
    )
    expect(badRange.ok).toBe(false)

    const badStep = parseBackupJson(
      JSON.stringify({
        app: 'Save365',
        version: 1,
        entries: [
          { amount: 30, savedAt: '2026-06-01T08:00:00Z', localDate: '2026-06-01' },
        ],
      }),
    )
    expect(badStep.ok).toBe(false)

    // Reset clears entries but keeps preferences
    const reset = resetEntries(withEntry)
    expect(Object.keys(reset.entries)).toHaveLength(0)
    expect(reset.settings.theme).toBe('dark')
    expect(reset.settings.hideWidgetTotal).toBe(true)
  })
})

