import { Check, Sparkles } from 'lucide-react'
import { memo, useCallback, useRef } from 'react'
import { useLedger } from '@/app/LedgerContext'
import { AMOUNTS, BLOCK_COUNT, formatINR, TARGET } from '@/domain/amounts'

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
  const { ledger, stats, justSavedAmount, saveAmount, hydrated } = useLedger()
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

  return (
    <section
      ref={onScrollRef}
      aria-label="Challenge board"
      className="save365-scroll h-full w-full"
    >
      <div className="mx-auto w-full max-w-[540px] px-3.5 pt-[calc(14px+var(--safe-top))] pb-[calc(92px+var(--safe-bottom))]">
        {/* Crisp Cupertino Rose & Porcelain header */}
        <header className="mb-4 flex items-center justify-between gap-3 px-0.5">
          <div className="min-w-0">
            <h1 className="font-display text-[26px] font-semibold tracking-tight leading-none text-foreground">
              Save365
            </h1>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Every block builds your {formatINR(TARGET)} goal
            </p>
          </div>
          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-[12px] font-semibold tabular-nums text-accent-foreground">
            <Sparkles className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
            <span>{stats.completedCount} / {BLOCK_COUNT}</span>
          </div>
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
