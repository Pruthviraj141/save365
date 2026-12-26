import { describe, expect, it } from 'vitest'
import {
  addEntry,
  createDefaultLedger,
  parseBackupJson,
  parseLedgerJson,
  serializeBackupJson,
} from './ledger'
import {
  buildUpiPaymentUriForTest,
  createDefaultUpiConfig,
  formatUpiAmount,
  isValidAndroidPackageName,
  normalizeRecipientName,
  shouldHandoffUpi,
  validateUpiId,
} from './upi'

describe('UPI validation and formatting', () => {
  it('accepts legitimate VPAs and trims outer whitespace without altering handle', () => {
    expect(validateUpiId('  alice.smith-01_x@okaxis  ')).toEqual({
      ok: true,
      value: 'alice.smith-01_x@okaxis',
    })
    expect(validateUpiId('9876543210@ybl')).toEqual({
      ok: true,
      value: '9876543210@ybl',
    })
    expect(validateUpiId('MySavings@custom.bank')).toEqual({
      ok: true,
      value: 'MySavings@custom.bank',
    })
  })

  it('rejects malformed, blank, control, multi-@, and URI-injection VPAs', () => {
    const bad = [
      '',
      '   ',
      'nohandle@',
      '@noLocal',
      'a@b@c',
      'has space@okaxis',
      'evil?am=1@okaxis',
      'evil&pa=x@okaxis',
      'evil#frag@okaxis',
      'evil/path@okaxis',
      'bad\nline@okaxis',
      'x@a',
      'a'.repeat(101) + '@bank',
    ]
    for (const sample of bad) {
      expect(validateUpiId(sample).ok).toBe(false)
    }
  })

  it('formats only valid integer grid amounts 1..365 with 2 decimals', () => {
    expect(formatUpiAmount(1)).toBe('1.00')
    expect(formatUpiAmount(50)).toBe('50.00')
    expect(formatUpiAmount(365)).toBe('365.00')
    expect(formatUpiAmount(0)).toBeNull()
    expect(formatUpiAmount(-10)).toBeNull()
    expect(formatUpiAmount(50.5)).toBeNull()
    expect(formatUpiAmount(366)).toBeNull()
    expect(formatUpiAmount(Number.NaN)).toBeNull()
  })

  it('builds safely encoded upi://pay URIs and validates package names', () => {
    const uri = buildUpiPaymentUriForTest({
      vpa: 'savings.jar@okhdfcbank',
      recipientName: 'Priya & Co',
      amount: 50,
    })
    expect(uri).not.toBeNull()
    const parsed = new URL(uri!)
    expect(parsed.protocol).toBe('upi:')
    expect(parsed.hostname).toBe('pay')
    expect(parsed.searchParams.get('pa')).toBe('savings.jar@okhdfcbank')
    expect(parsed.searchParams.get('pn')).toBe('Priya & Co')
    expect(parsed.searchParams.get('am')).toBe('50.00')
    expect(parsed.searchParams.get('cu')).toBe('INR')
    expect(parsed.searchParams.get('tn')).toBe('Save365 savings')

    expect(normalizeRecipientName('  Main\nSavings   Jar  ')).toBe('Main Savings Jar')
    expect(isValidAndroidPackageName('com.google.android.apps.nbu.paisa.user')).toBe(true)
    expect(isValidAndroidPackageName('bad package')).toBe(false)
    expect(isValidAndroidPackageName('singleword')).toBe(false)
  })

  it('keeps legacy ledgers backward-compatible and excludes UPI from portable backups by default', () => {
    const legacy = JSON.stringify({
      version: 1,
      entries: { '50': { savedAt: '2026-05-10T08:00:00Z', localDate: '2026-05-10' } },
      settings: {
        theme: 'light',
        haptics: true,
        reminderEnabled: true,
        reminderTime: '08:00',
        hideWidgetTotal: false,
      },
    })
    const parsedLegacy = parseLedgerJson(legacy)
    expect(parsedLegacy.ok).toBe(true)
    if (parsedLegacy.ok) {
      expect(parsedLegacy.value.settings.upi).toEqual(createDefaultUpiConfig())
      expect(shouldHandoffUpi(parsedLegacy.value.settings.upi)).toBe(false)
    }

    const ledger = addEntry(createDefaultLedger(), 365, new Date('2026-05-10T08:00:00Z')).ledger
    ledger.settings.upi = {
      vpa: 'demo.savings@okaxis',
      recipientName: 'Demo Savings',
      preferredPackage: 'com.google.android.apps.nbu.paisa.user',
      preferredAppLabel: 'Google Pay',
      enabled: true,
      onboardingCompleted: true,
    }
    expect(shouldHandoffUpi(ledger.settings.upi)).toBe(true)

    const exported = serializeBackupJson(ledger)
    expect(exported).not.toContain('demo.savings@okaxis')
    const reimported = parseBackupJson(exported)
    expect(reimported.ok).toBe(true)
    if (reimported.ok) {
      expect(reimported.value.ledger.settings.upi?.vpa).toBeNull()
    }
  })

  it('disables handoff when UPI is paused or missing', () => {
    expect(
      shouldHandoffUpi({
        ...createDefaultUpiConfig(),
        vpa: 'demo@bank',
        enabled: false,
        onboardingCompleted: true,
      }),
    ).toBe(false)
    expect(
      shouldHandoffUpi({
        ...createDefaultUpiConfig(),
        vpa: null,
        enabled: true,
        onboardingCompleted: true,
      }),
    ).toBe(false)
  })
})
