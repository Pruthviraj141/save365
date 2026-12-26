import { Check, Moon, Sun } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { memo, useCallback, useRef } from 'react'
import { useLedger } from '@/app/LedgerContext'
import { AMOUNTS } from '@/domain/amounts'

interface ChallengeScreenProps {
  onSelectSaved: (amount: number) => void
  onScrollRef?: React.RefObject<HTMLDivElement | null>
  disabled?: boolean
}

const TAP_SLOP_PX = 8

interface TileButtonProps {
  amount: number
  saved: boolean
  justSaved: boolean
  disabled: boolean
  onActivate: (amount: number, saved: boolean) => void
}

const TileButton = memo(function TileButton({
  amount,
  saved,
  justSaved,
  disabled,
  onActivate,
}: TileButtonProps) {
  const activePointerRef = useRef<{
    id: number
    startX: number
    startY: number
    cancelled: boolean
  } | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  const setPressed = (pressed: boolean) => {
    const el = buttonRef.current
    if (!el) return
    if (pressed) el.dataset.pressed = 'true'
    else delete el.dataset.pressed
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (!e.isPrimary) {
      if (activePointerRef.current) {
        activePointerRef.current.cancelled = true
      }
      setPressed(false)
      return
    }
    activePointerRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      cancelled: false,
    }
    setPressed(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const ptr = activePointerRef.current
    if (!ptr || ptr.id !== e.pointerId) return
    const dx = Math.abs(e.clientX - ptr.startX)
    const dy = Math.abs(e.clientY - ptr.startY)
    if (dx > TAP_SLOP_PX || dy > TAP_SLOP_PX) {
      ptr.cancelled = true
      setPressed(false)
    }
  }

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerRef.current?.id === e.pointerId) {
      activePointerRef.current.cancelled = true
    }
    setPressed(false)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const ptr = activePointerRef.current
    activePointerRef.current = null
    setPressed(false)
    if (disabled || !ptr || ptr.id !== e.pointerId || ptr.cancelled) return
    onActivate(amount, saved)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onActivate(amount, saved)
    }
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className="save365-tile"
      data-saved={saved ? 'true' : 'false'}
      data-just-saved={justSaved ? 'true' : 'false'}
      aria-label={saved ? `₹${amount}, saved` : `₹${amount}, available`}
      aria-pressed={saved}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerCancel}
      onPointerUp={handlePointerUp}
      onKeyDown={handleKeyDown}
    >
      <Check className="save365-tile-check" strokeWidth={2.8} aria-hidden="true" />
      <span>{amount}</span>
    </button>
  )
})

export function ChallengeScreen({
  onSelectSaved,
  onScrollRef,
  disabled = false,
}: ChallengeScreenProps) {
  const {
    ledger,
    justSavedAmount,
    saveAmount,
    hydrated,
    resolvedTheme,
    toggleTheme,
  } = useLedger()
  const isDisabled = disabled || !hydrated

  const handleActivate = useCallback(
    (amount: number, saved: boolean) => {
      if (saved) {
        onSelectSaved(amount)
      } else {
        void saveAmount(amount)
      }
    },
    [onSelectSaved, saveAmount],
  )

  const isDark = resolvedTheme === 'dark'

  return (
    <section
      ref={onScrollRef}
      aria-label="Challenge board"
      className="save365-scroll h-full w-full"
    >
      <div className="mx-auto w-full max-w-[540px] px-3 pt-[calc(14px+var(--safe-top))] pb-[calc(90px+var(--safe-bottom))]">
        {/* Quiet editorial stationery header with title & quick theme switch */}
        <header className="mb-3.5 flex items-center justify-between gap-3 border-b border-border/80 px-0.5 pb-3.5">
          <div className="min-w-0">
            <h1 className="font-display text-[25px] font-semibold tracking-tight leading-none text-foreground">
              Save365
            </h1>
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">
              365 envelopes · Pick any amount from ₹1 to ₹365
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-ring"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={resolvedTheme}
                initial={{ opacity: 0, rotate: -18, scale: 0.85 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 18, scale: 0.85 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="inline-flex items-center"
              >
                {isDark ? (
                  <Sun className="size-4" strokeWidth={1.9} />
                ) : (
                  <Moon className="size-4" strokeWidth={1.9} />
                )}
              </motion.span>
            </AnimatePresence>
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </header>

        <div className="save365-grid">
          {AMOUNTS.map((amount) => {
            const saved = Object.prototype.hasOwnProperty.call(
              ledger.entries,
              String(amount),
            )
            return (
              <TileButton
                key={amount}
                amount={amount}
                saved={saved}
                justSaved={justSavedAmount === amount}
                disabled={isDisabled}
                onActivate={handleActivate}
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}
