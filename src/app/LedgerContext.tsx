import { App as CapApp } from '@capacitor/app'
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { formatINR } from '@/domain/amounts'
import { getLocalDateString } from '@/domain/dates'
import {
  addEntry,
  computeStats,
  createDefaultLedger,
  type LedgerEntry,
  type LedgerSettings,
  type LedgerStats,
  type LedgerV1,
  type ParsedBackupPreview,
  parseBackupJson,
  removeEntry,
  resetEntries,
  serializeBackupJson,
  updateSettings as applySettingsPatch,
} from '@/domain/ledger'
import {
  createDefaultUpiConfig,
  shouldHandoffUpi,
  type UpiConfig,
  type UpiHandoffMode,
} from '@/domain/upi'
import {
  triggerCompleteAllHaptic,
  triggerSaveHaptic,
} from '@/platform/haptics'
import {
  consumeLaunchTab,
  exportBackupDocument,
  importBackupDocument,
  isNativeAndroid,
  refreshNativeWidgets,
  syncSystemBars,
} from '@/platform/nativeBridge'
import {
  checkReminderPermission,
  registerReminderTapListener,
  sendTestReminder,
  syncDailyReminder,
} from '@/platform/reminders'
import { loadLedger, persistLedger } from '@/platform/storage'
import {
  deletePersonalQrImage,
  openUpiPaymentHandoff,
  shareUpiQrHandoff,
} from '@/platform/upi'

export type AppTab = 'challenge' | 'insights'

export interface UndoState {
  amount: number
  savedAt: string
  id: number
  message?: string
}

interface LedgerContextValue {
  hydrated: boolean
  loadStatus: 'loading' | 'ready' | 'corrupt' | 'error'
  loadError: string | null
  writeError: string | null
  clearWriteError: () => void
  ledger: LedgerV1
  stats: LedgerStats
  resolvedTheme: 'light'
  activeTab: AppTab
  setActiveTab: (tab: AppTab) => void
  undoState: UndoState | null
  dismissUndo: () => void
  justSavedAmount: number | null
  celebrateComplete: boolean
  dismissCelebration: () => void
  reminderPermission: 'granted' | 'denied' | 'prompt' | 'unsupported'
  upiConfig: UpiConfig
  shouldShowUpiOnboarding: boolean
  saveUpiConfig: (next: {
    vpa: string | null
    recipientName: string
    preferredPackage: string | null
    preferredAppLabel: string | null
    qrSaved: boolean
    handoffMode: UpiHandoffMode
    enabled?: boolean
  }) => Promise<boolean>
  setUpiEnabled: (enabled: boolean) => Promise<boolean>
  skipUpiOnboarding: () => Promise<void>
  removeUpiConfig: () => Promise<boolean>
  saveAmount: (amount: number) => Promise<boolean>
  undoLastSave: () => Promise<boolean>
  removeAmount: (amount: number, expectedSavedAt?: string) => Promise<boolean>
  updateSettings: (
    patch: Partial<LedgerSettings>,
    options?: { requestPermission?: boolean },
  ) => Promise<{ ok: boolean; message?: string }>
  resetAllEntries: () => Promise<boolean>
  exportBackup: () => Promise<{ ok: boolean; cancelled?: boolean; message: string }>
  pickBackupForRestore: () => Promise<
    | { ok: true; preview: ParsedBackupPreview }
    | { ok: false; cancelled?: boolean; message: string }
  >
  confirmRestoreBackup: (ledger: LedgerV1) => Promise<boolean>
  triggerTestReminder: () => Promise<{ ok: boolean; message: string }>
  retryLoad: () => Promise<void>
  recoverEmptyLedger: () => Promise<void>
  getEntry: (amount: number) => LedgerEntry | undefined
  liveAnnouncement: string
}

const LedgerContext = createContext<LedgerContextValue | null>(null)

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'corrupt' | 'error'>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [writeError, setWriteError] = useState<string | null>(null)
  const [ledger, setLedger] = useState<LedgerV1>(() => createDefaultLedger())
  const [todayDate, setTodayDate] = useState<string>(() => getLocalDateString())
  const [activeTab, setActiveTab] = useState<AppTab>('challenge')
  const [undoState, setUndoState] = useState<UndoState | null>(null)
  const [justSavedAmount, setJustSavedAmount] = useState<number | null>(null)
  const [celebrateComplete, setCelebrateComplete] = useState(false)
  const [reminderPermission, setReminderPermission] = useState<
    'granted' | 'denied' | 'prompt' | 'unsupported'
  >('unsupported')
  const [liveAnnouncement, setLiveAnnouncement] = useState('')

  const ledgerRef = useRef<LedgerV1>(ledger)
  const writeChainRef = useRef<Promise<void>>(Promise.resolve())
  const undoTimerRef = useRef<number | null>(null)
  const undoSeqRef = useRef(0)
  const justSavedTimerRef = useRef<number | null>(null)
  const hydratedRef = useRef(false)
  const upiHandoffLockRef = useRef(false)

  useEffect(() => {
    ledgerRef.current = ledger
  }, [ledger])

  const resolvedTheme = 'light' as const

  const stats = useMemo(
    () => computeStats(ledger, todayDate),
    [ledger, todayDate],
  )

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
  }, [])

  const dismissUndo = useCallback(() => {
    clearUndoTimer()
    setUndoState(null)
  }, [clearUndoTimer])

  const showUndo = useCallback(
    (amount: number, savedAt: string, message?: string) => {
      clearUndoTimer()
      const id = ++undoSeqRef.current
      setUndoState({ amount, savedAt, id, message })
      undoTimerRef.current = window.setTimeout(() => {
        setUndoState((current) => (current?.id === id ? null : current))
        undoTimerRef.current = null
      }, message ? 5500 : 4500)
    },
    [clearUndoTimer],
  )

  const markJustSaved = useCallback((amount: number) => {
    if (justSavedTimerRef.current !== null) {
      window.clearTimeout(justSavedTimerRef.current)
    }
    setJustSavedAmount(amount)
    justSavedTimerRef.current = window.setTimeout(() => {
      setJustSavedAmount((cur) => (cur === amount ? null : cur))
      justSavedTimerRef.current = null
    }, 520)
  }, [])

  // Apply Cupertino Rose & Porcelain light theme to <html>, <meta name="theme-color">, and native bars
  useEffect(() => {
    const bgHex = '#FFF9FA'
    const root = document.documentElement
    root.classList.remove('dark')
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', bgHex)
    void syncSystemBars(false, bgHex)
  }, [])

  const loadLedgerIntoState = useCallback(async () => {
    const result = await loadLedger()
    if (result.status === 'ready') {
      ledgerRef.current = result.ledger
      setLedger(result.ledger)
      setLoadStatus('ready')
      hydratedRef.current = true
      const perm = await checkReminderPermission()
      setReminderPermission(perm)
      // Reconcile native surfaces silently without writing empty initial state
      const currentStats = computeStats(result.ledger, getLocalDateString())
      void syncDailyReminder(
        {
          enabled: result.ledger.settings.reminderEnabled,
          time: result.ledger.settings.reminderTime,
          isComplete: currentStats.isComplete,
          hasSavedToday: currentStats.hasSavedToday,
        },
        false,
      ).then((r) => setReminderPermission(r.permission))
      void refreshNativeWidgets()
    } else if (result.status === 'corrupt') {
      setLoadStatus('corrupt')
      setLoadError(result.error)
      hydratedRef.current = false
    } else {
      setLoadStatus('error')
      setLoadError(result.error)
      hydratedRef.current = false
    }
  }, [])

  const hydrate = useCallback(async () => {
    setLoadStatus('loading')
    setLoadError(null)
    await loadLedgerIntoState()
  }, [loadLedgerIntoState])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const result = await loadLedger()
      if (cancelled) return
      if (result.status === 'ready') {
        ledgerRef.current = result.ledger
        setLedger(result.ledger)
        setLoadStatus('ready')
        hydratedRef.current = true
        const perm = await checkReminderPermission()
        if (!cancelled) setReminderPermission(perm)
        const currentStats = computeStats(result.ledger, getLocalDateString())
        void syncDailyReminder(
          {
            enabled: result.ledger.settings.reminderEnabled,
            time: result.ledger.settings.reminderTime,
            isComplete: currentStats.isComplete,
            hasSavedToday: currentStats.hasSavedToday,
          },
          false,
        ).then((r) => {
          if (!cancelled) setReminderPermission(r.permission)
        })
        void refreshNativeWidgets()
      } else if (result.status === 'corrupt') {
        setLoadStatus('corrupt')
        setLoadError(result.error)
        hydratedRef.current = false
      } else {
        setLoadStatus('error')
        setLoadError(result.error)
        hydratedRef.current = false
      }
    })()
    return () => {
      cancelled = true
      clearUndoTimer()
      if (justSavedTimerRef.current !== null) {
        window.clearTimeout(justSavedTimerRef.current)
      }
    }
  }, [clearUndoTimer])

  // Reconcile launch tab, app resume, and reminder taps
  useEffect(() => {
    let active = true
    let removeStateListener: (() => void) | null = null
    let removeReminderListener: (() => void) | null = null

    const checkLaunchIntent = async () => {
      const tab = await consumeLaunchTab()
      if (active && tab) setActiveTab(tab)
    }

    void checkLaunchIntent()

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!active || !isActive) return
      const freshToday = getLocalDateString()
      setTodayDate(freshToday)
      void checkLaunchIntent()
      if (hydratedRef.current) {
        const current = ledgerRef.current
        const currentStats = computeStats(current, freshToday)
        void syncDailyReminder(
          {
            enabled: current.settings.reminderEnabled,
            time: current.settings.reminderTime,
            isComplete: currentStats.isComplete,
            hasSavedToday: currentStats.hasSavedToday,
          },
          false,
        ).then((r) => {
          if (active) setReminderPermission(r.permission)
        })
        void refreshNativeWidgets()
      }
    }).then((handle) => {
      if (!active) {
        void handle.remove()
      } else {
        removeStateListener = () => void handle.remove()
      }
    }).catch(() => {
      // Safe on browser preview
    })

    void registerReminderTapListener(() => {
      if (active) setActiveTab('challenge')
    }).then((cleanup) => {
      if (!active) cleanup()
      else removeReminderListener = cleanup
    })

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setTodayDate(getLocalDateString())
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      active = false
      removeStateListener?.()
      removeReminderListener?.()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const enqueueMutation = useCallback(
    <T,>(
      fn: () => Promise<T>,
    ): Promise<T> => {
      const next = writeChainRef.current.then(fn, fn)
      writeChainRef.current = next.then(
        () => undefined,
        () => undefined,
      )
      return next
    },
    [],
  )

  const commitLedger = useCallback(
    async (
      nextLedger: LedgerV1,
      prevLedger: LedgerV1,
      options?: { requestReminderPermission?: boolean },
    ): Promise<boolean> => {
      try {
        await persistLedger(nextLedger)
        ledgerRef.current = nextLedger
        setLedger(nextLedger)
        setWriteError(null)
        const nextStats = computeStats(nextLedger, getLocalDateString())
        void refreshNativeWidgets()
        void syncDailyReminder(
          {
            enabled: nextLedger.settings.reminderEnabled,
            time: nextLedger.settings.reminderTime,
            isComplete: nextStats.isComplete,
            hasSavedToday: nextStats.hasSavedToday,
          },
          options?.requestReminderPermission ?? false,
        ).then((r) => setReminderPermission(r.permission))
        return true
      } catch (err) {
        ledgerRef.current = prevLedger
        setLedger(prevLedger)
        setWriteError(
          err instanceof Error
            ? `Could not save changes: ${err.message}`
            : 'Could not save changes. Please try again.',
        )
        return false
      }
    },
    [],
  )

  const saveAmount = useCallback(
    async (amount: number): Promise<boolean> => {
      if (!hydratedRef.current || upiHandoffLockRef.current) return false
      // Acquire synchronous interaction lock to prevent double-tap / overlapping handoffs
      upiHandoffLockRef.current = true
      const upiSnapshot = ledgerRef.current.settings.upi
      try {
        const persisted = await enqueueMutation(async () => {
          const prev = ledgerRef.current
          const result = addEntry(prev, amount, new Date())
          if (!result.added || !result.entry) {
            return { ok: false as const, entry: null, ledger: prev }
          }
          const ok = await commitLedger(result.ledger, prev)
          if (!ok) return { ok: false as const, entry: null, ledger: prev }
          return { ok: true as const, entry: result.entry, ledger: result.ledger }
        })

        if (!persisted.ok || !persisted.entry) return false

        markJustSaved(amount)
        const newStats = computeStats(persisted.ledger, persisted.entry.localDate)
        setLiveAnnouncement(`${formatINR(amount)} saved`)
        if (newStats.isComplete) {
          void triggerCompleteAllHaptic(persisted.ledger.settings.haptics)
          dismissUndo()
          setCelebrateComplete(true)
        } else {
          void triggerSaveHaptic(persisted.ledger.settings.haptics)
          showUndo(amount, persisted.entry.savedAt)
        }

        // Optional native UPI handoff strictly after durable local write succeeds
        if (shouldHandoffUpi(upiSnapshot) && isNativeAndroid()) {
          const handoff =
            upiSnapshot.handoffMode === 'direct-link' && upiSnapshot.vpa
              ? await openUpiPaymentHandoff({
                  vpa: upiSnapshot.vpa,
                  amount,
                  preferredPackage: upiSnapshot.preferredPackage || undefined,
                })
              : await shareUpiQrHandoff({
                  vpa: upiSnapshot.vpa,
                  qrSaved: upiSnapshot.qrSaved,
                  amount,
                  preferredPackage: upiSnapshot.preferredPackage || undefined,
                })
          if (!handoff.launched) {
            const detail =
              handoff.reason === 'PREFERRED_APP_UNAVAILABLE'
                ? `${formatINR(amount)} marked. Preferred UPI app unavailable.`
                : upiSnapshot.handoffMode === 'qr-share'
                  ? `${formatINR(amount)} marked. Couldn’t share QR to UPI app.`
                  : `${formatINR(amount)} marked. Couldn’t open UPI app.`
            setLiveAnnouncement(detail)
            showUndo(amount, persisted.entry.savedAt, detail)
          }
        }
        return true
      } finally {
        upiHandoffLockRef.current = false
      }
    },
    [enqueueMutation, commitLedger, markJustSaved, showUndo, dismissUndo],
  )

  const upiConfig = useMemo<UpiConfig>(
    () => ledger.settings.upi ?? createDefaultUpiConfig(),
    [ledger.settings.upi],
  )

  const shouldShowUpiOnboarding =
    loadStatus === 'ready' && !upiConfig.onboardingCompleted

  const saveUpiConfig = useCallback(
    (next: {
      vpa: string | null
      recipientName: string
      preferredPackage: string | null
      preferredAppLabel: string | null
      qrSaved: boolean
      handoffMode: UpiHandoffMode
      enabled?: boolean
    }): Promise<boolean> => {
      if (!hydratedRef.current) return Promise.resolve(false)
      return enqueueMutation(async () => {
        const prev = ledgerRef.current
        const updated = applySettingsPatch(prev, {
          upi: {
            vpa: next.vpa,
            recipientName: next.recipientName,
            preferredPackage: next.preferredPackage,
            preferredAppLabel: next.preferredAppLabel,
            qrSaved: next.qrSaved,
            handoffMode: next.handoffMode,
            enabled: next.enabled ?? true,
            onboardingCompleted: true,
          },
        })
        return commitLedger(updated, prev)
      })
    },
    [enqueueMutation, commitLedger],
  )

  const setUpiEnabled = useCallback(
    (enabled: boolean): Promise<boolean> => {
      if (!hydratedRef.current) return Promise.resolve(false)
      return enqueueMutation(async () => {
        const prev = ledgerRef.current
        const currentUpi = prev.settings.upi ?? createDefaultUpiConfig()
        const updated = applySettingsPatch(prev, {
          upi: {
            ...currentUpi,
            enabled: currentUpi.vpa ? enabled : false,
          },
        })
        return commitLedger(updated, prev)
      })
    },
    [enqueueMutation, commitLedger],
  )

  const skipUpiOnboarding = useCallback(async (): Promise<void> => {
    if (!hydratedRef.current) return
    await enqueueMutation(async () => {
      const prev = ledgerRef.current
      const currentUpi = prev.settings.upi ?? createDefaultUpiConfig()
      const updated = applySettingsPatch(prev, {
        upi: {
          ...currentUpi,
          onboardingCompleted: true,
        },
      })
      await commitLedger(updated, prev)
    })
  }, [enqueueMutation, commitLedger])

  const removeUpiConfig = useCallback((): Promise<boolean> => {
    if (!hydratedRef.current) return Promise.resolve(false)
    return enqueueMutation(async () => {
      const prev = ledgerRef.current
      const updated = applySettingsPatch(prev, {
        upi: {
          ...createDefaultUpiConfig(),
          onboardingCompleted: true,
        },
      })
      const ok = await commitLedger(updated, prev)
      if (ok) {
        await deletePersonalQrImage()
      }
      return ok
    })
  }, [enqueueMutation, commitLedger])

  const removeAmount = useCallback(
    (amount: number, expectedSavedAt?: string): Promise<boolean> => {
      if (!hydratedRef.current) return Promise.resolve(false)
      return enqueueMutation(async () => {
        const prev = ledgerRef.current
        const result = removeEntry(prev, amount, expectedSavedAt)
        if (!result.removed) return false
        const ok = await commitLedger(result.ledger, prev)
        if (!ok) return false
        setUndoState((cur) =>
          cur && cur.amount === amount && (!expectedSavedAt || cur.savedAt === expectedSavedAt)
            ? null
            : cur,
        )
        setLiveAnnouncement(`${formatINR(amount)} removed`)
        return true
      })
    },
    [enqueueMutation, commitLedger],
  )

  const undoLastSave = useCallback(async (): Promise<boolean> => {
    const token = undoState
    if (!token) return false
    dismissUndo()
    return removeAmount(token.amount, token.savedAt)
  }, [undoState, dismissUndo, removeAmount])

  const updateSettings = useCallback(
    (
      patch: Partial<LedgerSettings>,
      options?: { requestPermission?: boolean },
    ): Promise<{ ok: boolean; message?: string }> => {
      if (!hydratedRef.current) {
        return Promise.resolve({ ok: false, message: 'Still loading.' })
      }
      return enqueueMutation(async () => {
        const prev = ledgerRef.current
        const next = applySettingsPatch(prev, patch)
        const ok = await commitLedger(next, prev, {
          requestReminderPermission: options?.requestPermission,
        })
        if (!ok) return { ok: false, message: 'Could not save settings.' }

        if (patch.reminderEnabled === true) {
          const nextStats = computeStats(next, getLocalDateString())
          const reminderRes = await syncDailyReminder(
            {
              enabled: true,
              time: next.settings.reminderTime,
              isComplete: nextStats.isComplete,
              hasSavedToday: nextStats.hasSavedToday,
            },
            Boolean(options?.requestPermission),
          )
          setReminderPermission(reminderRes.permission)
          if (!reminderRes.ok) {
            return { ok: true, message: reminderRes.message }
          }
        }
        return { ok: true }
      })
    },
    [enqueueMutation, commitLedger],
  )

  const resetAllEntries = useCallback((): Promise<boolean> => {
    if (!hydratedRef.current) return Promise.resolve(false)
    return enqueueMutation(async () => {
      const prev = ledgerRef.current
      const next = resetEntries(prev)
      dismissUndo()
      setCelebrateComplete(false)
      return commitLedger(next, prev)
    })
  }, [enqueueMutation, commitLedger, dismissUndo])

  const exportBackup = useCallback(async () => {
    try {
      const dateStr = getLocalDateString()
      const content = serializeBackupJson(ledgerRef.current)
      const result = await exportBackupDocument(
        `save365-backup-${dateStr}.json`,
        content,
      )
      if (result.cancelled) {
        return { ok: false, cancelled: true, message: 'Export cancelled.' }
      }
      if (!result.saved) {
        return { ok: false, message: 'Could not save backup file.' }
      }
      return { ok: true, message: 'Backup exported.' }
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Export failed.',
      }
    }
  }, [])

  const pickBackupForRestore = useCallback(async () => {
    try {
      const picked = await importBackupDocument()
      if (picked.cancelled || picked.content === null) {
        return { ok: false as const, cancelled: true, message: 'Import cancelled.' }
      }
      const parsed = parseBackupJson(picked.content)
      if (!parsed.ok) {
        return { ok: false as const, message: parsed.error }
      }
      return { ok: true as const, preview: parsed.value }
    } catch (err) {
      return {
        ok: false as const,
        message: err instanceof Error ? err.message : 'Could not read backup file.',
      }
    }
  }, [])

  const confirmRestoreBackup = useCallback(
    (nextLedger: LedgerV1): Promise<boolean> => {
      return enqueueMutation(async () => {
        const prev = ledgerRef.current
        dismissUndo()
        // Never silently replace existing local UPI destination from a backup
        const mergedLedger: LedgerV1 = {
          ...nextLedger,
          settings: {
            ...nextLedger.settings,
            upi: prev.settings.upi ?? createDefaultUpiConfig(),
          },
        }
        const ok = await commitLedger(mergedLedger, prev)
        if (ok) {
          hydratedRef.current = true
          setLoadStatus('ready')
          setLoadError(null)
        }
        return ok
      })
    },
    [enqueueMutation, commitLedger, dismissUndo],
  )

  const triggerTestReminder = useCallback(async () => {
    const res = await sendTestReminder()
    setReminderPermission(res.permission)
    return {
      ok: res.ok,
      message: res.ok
        ? 'Test reminder scheduled in a couple seconds.'
        : (res.message ?? 'Unable to schedule test reminder.'),
    }
  }, [])

  const recoverEmptyLedger = useCallback(async () => {
    const fresh = createDefaultLedger()
    await enqueueMutation(async () => {
      await persistLedger(fresh)
      ledgerRef.current = fresh
      setLedger(fresh)
      hydratedRef.current = true
      setLoadStatus('ready')
      setLoadError(null)
      void refreshNativeWidgets()
    })
  }, [enqueueMutation])

  const getEntry = useCallback(
    (amount: number) => ledger.entries[String(amount)],
    [ledger.entries],
  )

  const value = useMemo<LedgerContextValue>(
    () => ({
      hydrated: loadStatus === 'ready',
      loadStatus,
      loadError,
      writeError,
      clearWriteError: () => setWriteError(null),
      ledger,
      stats,
      resolvedTheme,
      activeTab,
      setActiveTab,
      undoState,
      dismissUndo,
      justSavedAmount,
      celebrateComplete,
      dismissCelebration: () => setCelebrateComplete(false),
      reminderPermission,
      upiConfig,
      shouldShowUpiOnboarding,
      saveUpiConfig,
      setUpiEnabled,
      skipUpiOnboarding,
      removeUpiConfig,
      saveAmount,
      undoLastSave,
      removeAmount,
      updateSettings,
      resetAllEntries,
      exportBackup,
      pickBackupForRestore,
      confirmRestoreBackup,
      triggerTestReminder,
      retryLoad: hydrate,
      recoverEmptyLedger,
      getEntry,
      liveAnnouncement,
    }),
    [
      loadStatus,
      loadError,
      writeError,
      ledger,
      stats,
      resolvedTheme,
      activeTab,
      undoState,
      dismissUndo,
      justSavedAmount,
      celebrateComplete,
      reminderPermission,
      upiConfig,
      shouldShowUpiOnboarding,
      saveUpiConfig,
      setUpiEnabled,
      skipUpiOnboarding,
      removeUpiConfig,
      saveAmount,
      undoLastSave,
      removeAmount,
      updateSettings,
      resetAllEntries,
      exportBackup,
      pickBackupForRestore,
      confirmRestoreBackup,
      triggerTestReminder,
      hydrate,
      recoverEmptyLedger,
      getEntry,
      liveAnnouncement,
    ],
  )

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext)
  if (!ctx) throw new Error('useLedger must be used inside LedgerProvider')
  return ctx
}
