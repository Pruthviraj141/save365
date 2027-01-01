import { describe, expect, it } from 'vitest'
import {
  addEntry,
  createDefaultLedger,
  parseBackupJson,
  parseLedgerJson,
  serializeBackupJson,
} from './ledger'
import {
  buildMinimalUpiUri,
  createDefaultUpiConfig,
  formatUpiAmount,
  isValidAndroidPackageName,
  normalizeRecipientName,
  shouldHandoffUpi,
  validateUpiId,
} from './upi'

describe('UPI validation, minimal URI, and QR config', () => {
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

  it('rejects malformed, blank, control, multi-@, short handle, and URI-injection VPAs', () => {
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

  it('formats only valid integer grid amounts 20..2000 (step 20) with 2 decimals', () => {
    expect(formatUpiAmount(20)).toBe('20.00')
    expect(formatUpiAmount(100)).toBe('100.00')
    expect(formatUpiAmount(2000)).toBe('2000.00')
    expect(formatUpiAmount(0)).toBeNull()
    expect(formatUpiAmount(1)).toBeNull()
    expect(formatUpiAmount(30)).toBeNull()
    expect(formatUpiAmount(365)).toBeNull()
    expect(formatUpiAmount(-20)).toBeNull()
    expect(formatUpiAmount(50.5)).toBeNull()
    expect(formatUpiAmount(2020)).toBeNull()
    expect(formatUpiAmount(Number.NaN)).toBeNull()
  })

  it('builds minimal upi://pay URIs containing ONLY pa, am, and cu=INR', () => {
    const uri = buildMinimalUpiUri({
      vpa: 'savings.jar@okhdfcbank',
      amount: 100,
    })
    expect(uri).not.toBeNull()
    const parsed = new URL(uri!)
    expect(parsed.protocol).toBe('upi:')
    expect(parsed.hostname).toBe('pay')
    expect(parsed.searchParams.get('pa')).toBe('savings.jar@okhdfcbank')
    expect(parsed.searchParams.get('am')).toBe('100.00')
    expect(parsed.searchParams.get('cu')).toBe('INR')
    expect(parsed.searchParams.has('pn')).toBe(false)
    expect(parsed.searchParams.has('tn')).toBe(false)
    expect(parsed.searchParams.has('mc')).toBe(false)

    expect(normalizeRecipientName('  Main\nSavings   Jar  ')).toBe('Main Savings Jar')
    expect(isValidAndroidPackageName('net.one97.paytm')).toBe(true)
    expect(isValidAndroidPackageName('com.google.android.apps.nbu.paisa.user')).toBe(true)
    expect(isValidAndroidPackageName('bad package')).toBe(false)
    expect(isValidAndroidPackageName('singleword')).toBe(false)
  })

  it('keeps legacy ledgers backward-compatible and defaults to qr-share mode', () => {
    const legacy = JSON.stringify({
      version: 1,
      entries: { '60': { savedAt: '2026-05-10T08:00:00Z', localDate: '2026-05-10' } },
      settings: {
        theme: 'light',
        haptics: true,
        reminderEnabled: true,
        reminderTime: '08:00',
        hideWidgetTotal: false,
        upi: {
          vpa: 'old@bank',
          recipientName: '',
          preferredPackage: null,
          preferredAppLabel: null,
          enabled: true,
          onboardingCompleted: true,
        },
      },
    })
    const parsedLegacy = parseLedgerJson(legacy)
    expect(parsedLegacy.ok).toBe(true)
    if (parsedLegacy.ok) {
      expect(parsedLegacy.value.settings.upi?.handoffMode).toBe('qr-share')
      expect(parsedLegacy.value.settings.upi?.qrSaved).toBe(false)
      expect(shouldHandoffUpi(parsedLegacy.value.settings.upi)).toBe(true)
    }

    const ledger = addEntry(createDefaultLedger(), 2000, new Date('2026-05-10T08:00:00Z')).ledger
    ledger.settings.upi = {
      vpa: 'demo.savings@okaxis',
      recipientName: 'Demo Savings',
      preferredPackage: 'net.one97.paytm',
      preferredAppLabel: 'Paytm',
      qrSaved: true,
      handoffMode: 'qr-share',
      enabled: true,
      onboardingCompleted: true,
    }
    const exported = serializeBackupJson(ledger)
    expect(exported).not.toContain('demo.savings@okaxis')
    const reimported = parseBackupJson(exported)
    expect(reimported.ok).toBe(true)
    if (reimported.ok) {
      expect(reimported.value.ledger.settings.upi).toEqual(createDefaultUpiConfig())
    }
  })

  it('disables handoff when paused or missing both VPA and QR', () => {
    expect(
      shouldHandoffUpi({
        ...createDefaultUpiConfig(),
        vpa: 'demo@bank',
        qrSaved: true,
        enabled: false,
        onboardingCompleted: true,
      }),
    ).toBe(false)
    expect(
      shouldHandoffUpi({
        ...createDefaultUpiConfig(),
        vpa: null,
        qrSaved: false,
        enabled: true,
        onboardingCompleted: true,
      }),
    ).toBe(false)
  })
})
