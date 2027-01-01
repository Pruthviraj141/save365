import { App as CapApp } from '@capacitor/app'
import { BarChart3, Check, Grid3x3, RotateCcw } from 'lucide-react'
import {
  animate,
  AnimatePresence,
  motion,
  MotionConfig,
  useMotionValue,
} from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type AppTab, LedgerProvider, useLedger } from '@/app/LedgerContext'
import { Button } from '@/components/ui/button'
import { BLOCK_COUNT, formatINR, TARGET } from '@/domain/amounts'
import { ChallengeScreen } from '@/features/challenge/ChallengeScreen'
import { EntryDetailSheet } from '@/features/challenge/EntryDetailSheet'
import { InsightsScreen } from '@/features/insights/InsightsScreen'
import { SettingsSheet } from '@/features/settings/SettingsSheet'
import { UpiSetupSheet } from '@/features/upi/UpiSetupSheet'

const SWIPE_SLOP_PX = 10
const SWIPE_THRESHOLD_RATIO = 0.2
const SWIPE_VELOCITY_PX_S = 500
const SWIPE_MIN_FLICK_PX = 32

function resistance(overscroll: number): number {
  return overscroll * 0.22
}

function Save365Shell() {
  const {
    loadStatus,
    loadError,
    writeError,
    clearWriteError,
    activeTab,
    setActiveTab,
    undoState,
    undoLastSave,
    removeAmount,
    getEntry,
    upiConfig,
    shouldShowUpiOnboarding,
    saveUpiConfig,
    skipUpiOnboarding,
    celebrateComplete,
    dismissCelebration,
    retryLoad,
    recoverEmptyLedger,
    liveAnnouncement,
  } = useLedger()

  const [detailAmount, setDetailAmount] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsNestedOpen, setSettingsNestedOpen] = useState(false)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const challengeScrollRef = useRef<HTMLDivElement | null>(null)
  const insightsScrollRef = useRef<HTMLDivElement | null>(null)
  const pageWidthRef = useRef<number>(360)
  const trackX = useMotionValue(0)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    lastX: number
    lastTime: number
    velocityX: number
    locked: 'none' | 'horizontal' | 'vertical'
    baseOffset: number
    aborted: boolean
  } | null>(null)

  const hasOverlayOpen =
    detailOpen ||
    removeConfirmOpen ||
    settingsOpen ||
    settingsNestedOpen ||
    shouldShowUpiOnboarding ||
    celebrateComplete

  // Sync page width & track position when tab or viewport size changes
  const snapToTab = useCallback(
    (tab: AppTab, immediate = false) => {
      const width = viewportRef.current?.clientWidth || pageWidthRef.current || 360
      pageWidthRef.current = width
      const target = tab === 'challenge' ? 0 : -width
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      if (immediate || prefersReduced) {
        trackX.set(target)
      } else {
        animate(trackX, target, {
          type: 'spring',
          stiffness: 380,
          damping: 36,
          mass: 0.9,
        })
      }
    },
    [trackX],
  )

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const updateWidth = () => {
      const w = el.clientWidth || 360
      pageWidthRef.current = w
      snapToTab(activeTab, true)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [activeTab, snapToTab])

  useEffect(() => {
    snapToTab(activeTab, false)
  }, [activeTab, snapToTab])

  // Android Back button priority: overlays first -> Insights to Challenge -> normal exit
  useEffect(() => {
    let active = true
    let removeListener: (() => void) | null = null

    void CapApp.addListener('backButton', () => {
      if (removeConfirmOpen) {
        setRemoveConfirmOpen(false)
        return
      }
      if (detailOpen) {
        setDetailOpen(false)
        return
      }
      if (settingsNestedOpen) {
        // Radix AlertDialog handles its own dismissal via escape/back when open;
        // do not exit the app.
        return
      }
      if (settingsOpen) {
        setSettingsOpen(false)
        return
      }
      if (shouldShowUpiOnboarding) {
        void skipUpiOnboarding()
        return
      }
      if (celebrateComplete) {
        dismissCelebration()
        return
      }
      if (activeTab === 'insights') {
        setActiveTab('challenge')
        return
      }
      void CapApp.exitApp()
    })
      .then((handle) => {
        if (!active) void handle.remove()
        else removeListener = () => void handle.remove()
      })
      .catch(() => {
        // Web preview
      })

    return () => {
      active = false
      removeListener?.()
    }
  }, [
    removeConfirmOpen,
    detailOpen,
    settingsNestedOpen,
    settingsOpen,
    shouldShowUpiOnboarding,
    skipUpiOnboarding,
    celebrateComplete,
    dismissCelebration,
    activeTab,
    setActiveTab,
  ])

  const openEntryDetail = useCallback((amount: number) => {
    setDetailAmount(amount)
    setDetailOpen(true)
  }, [])

  const handleConfirmRemove = useCallback(
    async (amount: number, savedAt: string) => {
      await removeAmount(amount, savedAt)
    },
    [removeAmount],
  )

  // Horizontal swipe gesture handler with direction lock & soft edge resistance
  const onPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hasOverlayOpen) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (!e.isPrimary) {
      if (dragRef.current) dragRef.current.aborted = true
      return
    }
    const width = viewportRef.current?.clientWidth || pageWidthRef.current || 360
    pageWidthRef.current = width
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      locked: 'none',
      baseOffset: activeTab === 'challenge' ? 0 : -width,
      aborted: false,
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId || drag.aborted || hasOverlayOpen) {
      return
    }
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY

    if (drag.locked === 'none') {
      if (Math.abs(dx) < SWIPE_SLOP_PX && Math.abs(dy) < SWIPE_SLOP_PX) return
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        drag.locked = 'horizontal'
      } else {
        drag.locked = 'vertical'
        return
      }
    }

    if (drag.locked !== 'horizontal') return

    const now = performance.now()
    const dt = Math.max(1, now - drag.lastTime)
    drag.velocityX = ((e.clientX - drag.lastX) / dt) * 1000
    drag.lastX = e.clientX
    drag.lastTime = now

    const width = pageWidthRef.current
    const rawX = drag.baseOffset + dx
    let clampedX = rawX
    if (rawX > 0) {
      clampedX = resistance(rawX)
    } else if (rawX < -width) {
      clampedX = -width - resistance(-width - rawX)
    }
    trackX.set(clampedX)
  }

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null

    if (drag.locked !== 'horizontal') return

    const width = pageWidthRef.current
    const dx = e.clientX - drag.startX
    const absDx = Math.abs(dx)
    const shouldSwitchByDistance = absDx >= width * SWIPE_THRESHOLD_RATIO
    const shouldSwitchByFlick =
      absDx >= SWIPE_MIN_FLICK_PX && Math.abs(drag.velocityX) >= SWIPE_VELOCITY_PX_S

    if (!cancelled && !drag.aborted) {
      if (activeTab === 'challenge' && dx < 0 && (shouldSwitchByDistance || shouldSwitchByFlick)) {
        setActiveTab('insights')
        snapToTab('insights')
        return
      }
      if (activeTab === 'insights' && dx > 0 && (shouldSwitchByDistance || shouldSwitchByFlick)) {
        setActiveTab('challenge')
        snapToTab('challenge')
        return
      }
    }
    snapToTab(activeTab)
  }

  if (loadStatus === 'corrupt' || loadStatus === 'error') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6">
          <h1 className="text-lg font-semibold">Unable to open saved ledger</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {loadError ?? 'Your stored data could not be read. Save365 did not overwrite it.'}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button
              type="button"
              onClick={() => void retryLoad()}
              className="h-11 rounded-xl bg-primary text-primary-foreground"
            >
              <RotateCcw className="mr-2 size-4" />
              Try again
            </Button>
            {loadStatus === 'corrupt' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void recoverEmptyLedger()}
                className="h-11 rounded-xl border-border text-destructive"
              >
                Start fresh empty ledger
              </Button>
            )}
          </div>
        </div>
      </main>
    )
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-canvas-gradient text-foreground">
      {/* Screen-reader live region for save/undo announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Horizontally translated two-page track (both pages stay mounted & preserve scroll) */}
      <div
        ref={viewportRef}
        className="h-full w-full overflow-hidden"
        style={{ touchAction: 'pan-y pinch-zoom' }}
        onPointerDownCapture={onPointerDownCapture}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
      >
        <motion.div
          className="flex h-full w-[200%] will-change-transform"
          style={{ x: trackX }}
        >
          <div className="h-full w-1/2 shrink-0">
            <ChallengeScreen
              onSelectSaved={openEntryDetail}
              onScrollRef={challengeScrollRef}
              disabled={hasOverlayOpen}
            />
          </div>
          <div className="h-full w-1/2 shrink-0">
            <InsightsScreen
              onOpenSettings={() => setSettingsOpen(true)}
              onSelectEntry={openEntryDetail}
              onScrollRef={insightsScrollRef}
              isActive={activeTab === 'insights'}
            />
          </div>
        </motion.div>
      </div>

      {/* Write error retry banner */}
      <AnimatePresence>
        {writeError && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-x-0 bottom-[calc(74px+var(--safe-bottom))] z-40 mx-auto w-[calc(100%-24px)] max-w-[460px]"
          >
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-surface px-4 py-3 text-[13px] text-destructive">
              <span className="min-w-0 flex-1">{writeError}</span>
              <button
                type="button"
                onClick={clearWriteError}
                className="shrink-0 font-semibold text-foreground"
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Single unobtrusive Undo snackbar above navigation */}
      <AnimatePresence>
        {undoState && !writeError && (
          <motion.div
            key={undoState.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 bottom-[calc(74px+var(--safe-bottom))] z-30 flex justify-center px-4"
          >
            <div className="pointer-events-auto flex w-full max-w-[380px] items-center justify-between gap-4 rounded-2xl bg-[var(--snackbar-bg)] px-4 py-2.5 text-[14px] text-[var(--snackbar-fg)]">
              <span className="tabular-nums font-medium">
                {undoState.message ?? `${formatINR(undoState.amount)} saved`}
              </span>
              <button
                type="button"
                onClick={() => void undoLastSave()}
                className="shrink-0 rounded-lg px-2 py-1 text-[14px] font-semibold text-[var(--snackbar-action)] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-current"
              >
                Undo
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fixed compact two-tab bottom navigation */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white/92 backdrop-blur-md pb-[var(--safe-bottom)]"
      >
        <div className="mx-auto grid h-[60px] max-w-[540px] grid-cols-2">
          <NavTabButton
            label="Challenge"
            active={activeTab === 'challenge'}
            onClick={() => setActiveTab('challenge')}
            icon={<Grid3x3 className="size-[19px]" strokeWidth={1.8} />}
          />
          <NavTabButton
            label="Insights"
            active={activeTab === 'insights'}
            onClick={() => setActiveTab('insights')}
            icon={<BarChart3 className="size-[19px]" strokeWidth={1.8} />}
          />
        </div>
      </nav>

      {/* Completed entry details & removal confirmation */}
      <EntryDetailSheet
        amount={detailAmount}
        entry={detailAmount !== null ? getEntry(detailAmount) : undefined}
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open)
          if (!open) setRemoveConfirmOpen(false)
        }}
        onConfirmRemove={handleConfirmRemove}
        confirmOpen={removeConfirmOpen}
        onConfirmOpenChange={setRemoveConfirmOpen}
      />

      {/* Settings bottom sheet */}
      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onNestedOverlayChange={setSettingsNestedOpen}
      />

      {/* First-launch optional UPI setup (shown once after hydration) */}
      <UpiSetupSheet
        open={shouldShowUpiOnboarding && !settingsOpen && !detailOpen}
        mode="onboarding"
        initialConfig={upiConfig}
        onOpenChange={(open) => {
          if (!open && shouldShowUpiOnboarding) {
            void skipUpiOnboarding()
          }
        }}
        onSave={async (next) => saveUpiConfig({ ...next, enabled: true })}
        onSkip={skipUpiOnboarding}
      />

      {/* Restrained full-365 completion dialog */}
      <AnimatePresence>
        {celebrateComplete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="complete-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="w-full max-w-xs rounded-[24px] border border-border bg-surface p-6 text-center"
            >
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.08, type: 'spring', stiffness: 420, damping: 24 }}
                className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-satin"
              >
                <Check className="size-7" strokeWidth={2.5} />
              </motion.div>
              <h2 id="complete-title" className="mt-4 text-xl font-semibold text-foreground">
                All {BLOCK_COUNT} blocks saved
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
                {formatINR(TARGET)} recorded offline. Reminders are paused until you remove or reset an entry.
              </p>
              <Button
                type="button"
                onClick={dismissCelebration}
                className="mt-5 h-11 w-full rounded-xl bg-primary-satin border-0"
              >
                Done
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function NavTabButton({
  label,
  active,
  onClick,
  icon,
}: {
  label: string
  active: boolean
  onClick: () => void
  icon: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={
        'relative flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-2 focus-visible:outline-ring ' +
        (active ? 'text-primary' : 'text-muted-foreground hover:text-foreground')
      }
    >
      {active && (
        <motion.span
          layoutId="save365-nav-indicator"
          className="absolute top-0 h-[2px] w-10 rounded-full bg-primary"
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        />
      )}
      {icon}
      <span className="text-[12px] font-medium leading-none">{label}</span>
    </button>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LedgerProvider>
        <Save365Shell />
      </LedgerProvider>
    </MotionConfig>
  )
}
