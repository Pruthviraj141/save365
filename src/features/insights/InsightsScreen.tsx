import { Check, Moon, Settings, Shuffle, Sparkles, Sun } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLedger } from '@/app/LedgerContext'
import { AMOUNTS, formatINR, TARGET } from '@/domain/amounts'
import {
  addCalendarDays,
  formatMonthLong,
  formatMonthShort,
  formatReadableDate,
  formatReadableDateTime,
  getLocalDateString,
} from '@/domain/dates'

interface InsightsScreenProps {
  onOpenSettings: () => void
  onSelectEntry: (amount: number) => void
  onScrollRef?: React.RefObject<HTMLDivElement | null>
  isActive: boolean
}

const MILESTONES = [
  { label: '₹10k', amount: 10000 },
  { label: '₹25k', amount: 25000 },
  { label: 'Halfway', amount: 33398 },
  { label: '₹50k', amount: 50000 },
  { label: 'Goal', amount: TARGET },
] as const

const TIERS = [
  { label: '₹1–75', min: 1, max: 75 },
  { label: '₹76–150', min: 76, max: 150 },
  { label: '₹151–225', min: 151, max: 225 },
  { label: '₹226–300', min: 226, max: 300 },
  { label: '₹301–365', min: 301, max: 365 },
] as const

function useAnimatedInteger(target: number, isActive: boolean): number {
  const [display, setDisplay] = useState(target)
  const displayRef = useRef(target)

  const prefersReduced =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (!isActive || prefersReduced) return
    const from = displayRef.current
    if (from === target) return

    const delta = target - from
    const duration = 420
    const start = performance.now()
    let rafId = 0

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const val = Math.round(from + delta * eased)
      displayRef.current = val
      setDisplay(val)
      if (t < 1) {
        rafId = requestAnimationFrame(step)
      } else {
        displayRef.current = target
        setDisplay(target)
      }
    }
    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [target, isActive, prefersReduced])

  return !isActive || prefersReduced ? target : display
}

function formatPercent(ratio: number): string {
  const pct = ratio * 100
  if (pct === 0) return '0%'
  if (pct >= 100) return '100%'
  if (pct < 1) return `${pct.toFixed(1)}%`
  return `${Math.round(pct)}%`
}

export function InsightsScreen({
  onOpenSettings,
  onSelectEntry,
  onScrollRef,
  isActive,
}: InsightsScreenProps) {
  const { ledger, stats, resolvedTheme, toggleTheme, saveAmount } = useLedger()
  const [heroMode, setHeroMode] = useState<'money' | 'blocks'>('money')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const [suggestedPick, setSuggestedPick] = useState<number | null>(null)
  const [pickSpinKey, setPickSpinKey] = useState(0)

  const animatedTotal = useAnimatedInteger(stats.totalSaved, isActive)
  const animatedRemaining = useAnimatedInteger(stats.remainingAmount, isActive)
  const animatedCompleted = useAnimatedInteger(stats.completedCount, isActive)
  const animatedDays = useAnimatedInteger(stats.activeDays, isActive)
  const animatedStreak = useAnimatedInteger(stats.currentStreak, isActive)

  const availableAmounts = useMemo(
    () =>
      AMOUNTS.filter(
        (amt) => !Object.prototype.hasOwnProperty.call(ledger.entries, String(amt)),
      ),
    [ledger.entries],
  )

  const activePick = useMemo(() => {
    if (availableAmounts.length === 0) return null
    if (suggestedPick !== null && availableAmounts.includes(suggestedPick)) {
      return suggestedPick
    }
    // Deterministic starter pick (middle available) until user shuffles
    return availableAmounts[Math.floor(availableAmounts.length / 2)]
  }, [availableAmounts, suggestedPick])

  const rollSuggestion = () => {
    if (availableAmounts.length === 0) return
    const candidates =
      availableAmounts.length > 1 && activePick !== null
        ? availableAmounts.filter((a) => a !== activePick)
        : availableAmounts
    const picked = candidates[Math.floor(Math.random() * candidates.length)]
    setSuggestedPick(picked)
    setPickSpinKey((k) => k + 1)
  }

  // Build 12-week (84 days) activity matrix ending today
  const activityGrid = useMemo(() => {
    const today = getLocalDateString()
    const byDate = new Map<string, { total: number; blocks: number }>()
    for (const [key, entry] of Object.entries(ledger.entries)) {
      const amount = Number(key)
      if (!Number.isFinite(amount)) continue
      const prev = byDate.get(entry.localDate) ?? { total: 0, blocks: 0 }
      byDate.set(entry.localDate, {
        total: prev.total + amount,
        blocks: prev.blocks + 1,
      })
    }

    const days: { date: string; total: number; blocks: number }[] = []
    for (let offset = -83; offset <= 0; offset++) {
      const date = addCalendarDays(today, offset)
      const info = byDate.get(date) ?? { total: 0, blocks: 0 }
      days.push({ date, total: info.total, blocks: info.blocks })
    }
    return days
  }, [ledger.entries])

  // Tier breakdown
  const tierStats = useMemo(() => {
    return TIERS.map((tier) => {
      const totalInTier = tier.max - tier.min + 1
      let done = 0
      for (let amt = tier.min; amt <= tier.max; amt++) {
        if (Object.prototype.hasOwnProperty.call(ledger.entries, String(amt))) {
          done += 1
        }
      }
      return {
        ...tier,
        done,
        total: totalInTier,
        ratio: done / totalInTier,
      }
    })
  }, [ledger.entries])

  const nextMilestone = useMemo(
    () => MILESTONES.find((m) => stats.totalSaved < m.amount) ?? null,
    [stats.totalSaved],
  )

  const maxMonthlyTotal = useMemo(() => {
    if (stats.monthlyTotals.length === 0) return 1
    return Math.max(...stats.monthlyTotals.map((m) => m.total), 1)
  }, [stats.monthlyTotals])

  const recentHistory = useMemo(() => stats.history.slice(0, 60), [stats.history])
  const chartMonths = useMemo(
    () => stats.monthlyTotals.slice(-6),
    [stats.monthlyTotals],
  )

  const activeMonthInfo = useMemo(() => {
    const key = selectedMonth ?? stats.thisMonthKey
    return (
      stats.monthlyTotals.find((m) => m.yearMonth === key) ?? {
        yearMonth: key,
        total: 0,
        blocks: 0,
      }
    )
  }, [selectedMonth, stats.monthlyTotals, stats.thisMonthKey])

  const selectedDayInfo = useMemo(() => {
    if (!selectedDay) return null
    return activityGrid.find((d) => d.date === selectedDay) ?? null
  }, [selectedDay, activityGrid])

  const isDark = resolvedTheme === 'dark'
  const ringRatio = heroMode === 'money' ? stats.amountProgress : stats.blockProgress
  const ringCircumference = 2 * Math.PI * 34

  return (
    <section
      ref={onScrollRef}
      aria-label="Insights"
      className="save365-scroll h-full w-full"
    >
      <div className="mx-auto w-full max-w-[540px] px-4 pt-[calc(14px+var(--safe-top))] pb-[calc(96px+var(--safe-bottom))]">
        {/* Editorial Header */}
        <header className="flex items-center justify-between pb-5">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-tight leading-none text-foreground">
              Insights
            </h1>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Your personal ₹66,795 savings journal
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleTheme()}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex size-10 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-muted active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-ring"
            >
              {isDark ? (
                <Sun className="size-[18px]" strokeWidth={1.85} />
              ) : (
                <Moon className="size-[18px]" strokeWidth={1.85} />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              className="flex size-10 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-muted active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Settings className="size-[18px]" strokeWidth={1.85} />
            </button>
          </div>
        </header>

        {/* Hero Card with Animated Progress Ring & Mode Switch */}
        <motion.div
          initial={false}
          animate={{ opacity: isActive ? 1 : 0.9, y: isActive ? 0 : 8 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-border bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="inline-flex rounded-xl bg-tile p-0.5 text-[12px] font-medium">
                {(['money', 'blocks'] as const).map((mode) => {
                  const active = heroMode === mode
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setHeroMode(mode)}
                      className={
                        'relative rounded-lg px-2.5 py-1 transition-colors ' +
                        (active ? 'text-primary-foreground' : 'text-muted-foreground')
                      }
                    >
                      {active && (
                        <motion.span
                          layoutId="insights-hero-mode"
                          className="absolute inset-0 rounded-lg bg-primary-satin"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="relative z-10 capitalize">{mode}</span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-3 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-[36px] leading-[1.05] font-semibold tracking-tight tabular-nums text-foreground">
                  {heroMode === 'money'
                    ? formatINR(animatedTotal)
                    : `${animatedCompleted}`}
                </span>
                <span className="text-[14px] tabular-nums text-muted-foreground">
                  {heroMode === 'money' ? `of ${formatINR(TARGET)}` : 'of 365 blocks'}
                </span>
              </div>

              <p className="mt-1.5 text-[13px] tabular-nums text-muted-foreground">
                {heroMode === 'money'
                  ? `${formatINR(animatedRemaining)} left to complete`
                  : `${stats.remainingBlocks} blocks still open`}
              </p>
            </div>

            {/* Animated Radial Ring */}
            <div className="relative flex size-[84px] shrink-0 items-center justify-center">
              <svg viewBox="0 0 84 84" className="size-full -rotate-90" aria-hidden="true">
                <defs>
                  <linearGradient id="sakura-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#EC4899" />
                    <stop offset="100%" stopColor="#B83260" />
                  </linearGradient>
                </defs>
                <circle
                  cx="42"
                  cy="42"
                  r="34"
                  fill="none"
                  stroke="var(--tile)"
                  strokeWidth="6.5"
                />
                <motion.circle
                  cx="42"
                  cy="42"
                  r="34"
                  fill="none"
                  stroke="url(#sakura-ring-grad)"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  initial={false}
                  animate={{
                    strokeDashoffset: isActive
                      ? ringCircumference * (1 - Math.max(0, Math.min(1, ringRatio)))
                      : ringCircumference,
                  }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
              <span className="absolute text-[14px] font-semibold tabular-nums text-foreground">
                {formatPercent(ringRatio)}
              </span>
            </div>
          </div>

          {/* Milestones strip */}
          <div className="mt-4 border-t border-border pt-3.5">
            <div className="flex items-center justify-between gap-1">
              {MILESTONES.map((m) => {
                const reached = stats.totalSaved >= m.amount
                return (
                  <div
                    key={m.label}
                    className="flex flex-col items-center gap-1 min-w-0 flex-1"
                  >
                    <motion.div
                      initial={false}
                      animate={{ scale: reached ? 1 : 0.9 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      className={
                        'flex size-6 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors ' +
                        (reached
                          ? 'border-transparent bg-primary-satin'
                          : 'border-border bg-background text-muted-foreground')
                      }
                    >
                      {reached ? <Check className="size-3.5" strokeWidth={2.6} /> : '·'}
                    </motion.div>
                    <span
                      className={
                        'text-[11px] tabular-nums truncate max-w-full ' +
                        (reached ? 'font-semibold text-foreground' : 'text-muted-foreground')
                      }
                    >
                      {m.label}
                    </span>
                  </div>
                )
              })}
            </div>
            <p className="mt-2.5 text-center text-[12px] text-muted-foreground tabular-nums">
              {nextMilestone
                ? `${formatINR(nextMilestone.amount - stats.totalSaved)} away from ${nextMilestone.label}`
                : 'Every milestone reached — ₹66,795 complete'}
            </p>
          </div>
        </motion.div>

        {/* Interactive Mystery Pick Card */}
        <motion.div
          initial={false}
          animate={{ opacity: isActive ? 1 : 0.9, y: isActive ? 0 : 10 }}
          transition={{ duration: 0.34, delay: isActive ? 0.05 : 0, ease: [0.22, 1, 0.36, 1] }}
          className="mt-4 rounded-2xl border border-border bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" strokeWidth={2} />
              <span className="text-[14px] font-semibold text-foreground">
                Today’s pick
              </span>
            </div>
            {availableAmounts.length > 0 && (
              <button
                type="button"
                onClick={rollSuggestion}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted active:scale-[0.96]"
              >
                <Shuffle className="size-3.5" />
                Surprise me
              </button>
            )}
          </div>

          {activePick === null ? (
            <p className="mt-3 text-[13px] text-muted-foreground">
              All 365 envelopes are sealed. Nothing left to pick.
            </p>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={`${activePick}-${pickSpinKey}`}
                    initial={{ rotateX: -75, opacity: 0, scale: 0.9 }}
                    animate={{ rotateX: 0, opacity: 1, scale: 1 }}
                    exit={{ rotateX: 75, opacity: 0, scale: 0.9 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-tile-border bg-tile font-display text-[19px] font-semibold tabular-nums text-foreground"
                  >
                    ₹{activePick}
                  </motion.div>
                </AnimatePresence>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-foreground">
                    Envelope #{activePick} is open
                  </div>
                  <div className="text-[12px] text-muted-foreground">
                    {availableAmounts.length} envelopes left to choose
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void saveAmount(activePick)}
                className="h-10 shrink-0 rounded-xl bg-primary-satin px-3.5 text-[13px] font-semibold transition-transform active:scale-[0.95]"
              >
                Save ₹{activePick}
              </button>
            </div>
          )}
        </motion.div>

        {/* Aligned compact statistics */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <StatCard
            label="Active days"
            value={String(animatedDays)}
            detail={stats.activeDays === 1 ? '1 saving date' : `${stats.activeDays} saving dates`}
          />
          <StatCard
            label="Current streak"
            value={animatedStreak === 1 ? '1 day' : `${animatedStreak} days`}
            detail={`Best streak: ${stats.longestStreak}`}
          />
        </div>

        {/* 12-Week Consistency Heatmap */}
        <motion.div
          initial={false}
          animate={{ opacity: isActive ? 1 : 0.85, y: isActive ? 0 : 10 }}
          transition={{ duration: 0.36, delay: isActive ? 0.08 : 0, ease: [0.22, 1, 0.36, 1] }}
          className="mt-5 border-t border-border pt-5"
        >
          <div className="flex items-baseline justify-between gap-2 pb-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
              12-week rhythm
            </h2>
            <span className="text-[12px] text-muted-foreground">
              Tap any day
            </span>
          </div>

          <div
            className="grid grid-flow-col grid-rows-7 gap-1.5 rounded-2xl border border-border bg-surface p-3"
            role="grid"
            aria-label="12-week saving activity"
          >
            {activityGrid.map((day) => {
              const isSelected = selectedDay === day.date
              const level =
                day.blocks === 0 ? 0 : day.blocks === 1 ? 1 : day.blocks === 2 ? 2 : 3
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : day.date)}
                  aria-label={`${formatReadableDate(day.date)}: ${day.blocks} blocks, ${formatINR(day.total)}`}
                  className={
                    'aspect-square w-full rounded-[4px] transition-transform active:scale-90 ' +
                    (isSelected ? 'ring-2 ring-ring ring-offset-1 ring-offset-surface ' : '') +
                    (level === 0
                      ? 'bg-tile'
                      : level === 1
                        ? 'bg-primary/45'
                        : level === 2
                          ? 'bg-primary/75'
                          : 'bg-primary')
                  }
                />
              )
            })}
          </div>

          <AnimatePresence mode="wait">
            {selectedDayInfo && (
              <motion.div
                key={selectedDayInfo.date}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16 }}
                className="mt-2.5 flex items-center justify-between rounded-xl bg-tile px-3 py-2 text-[12.5px] tabular-nums text-foreground"
              >
                <span>{formatReadableDate(selectedDayInfo.date)}</span>
                <span className="font-medium">
                  {selectedDayInfo.blocks === 0
                    ? 'No blocks'
                    : `${selectedDayInfo.blocks} ${selectedDayInfo.blocks === 1 ? 'block' : 'blocks'} · ${formatINR(selectedDayInfo.total)}`}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Bracket Balance */}
        <div className="mt-5 border-t border-border pt-5">
          <div className="flex items-baseline justify-between pb-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
              Envelope tiers
            </h2>
            <span className="text-[12px] text-muted-foreground tabular-nums">
              {stats.completedCount} / 365
            </span>
          </div>
          <div className="space-y-2.5">
            {tierStats.map((tier, idx) => (
              <div key={tier.label} className="flex items-center gap-3">
                <span className="w-16 shrink-0 text-[12px] font-medium tabular-nums text-muted-foreground">
                  {tier.label}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-tile">
                  <motion.div
                    className="save365-bar h-full w-full origin-left rounded-full bg-primary-satin"
                    initial={false}
                    animate={{ scaleX: isActive ? tier.ratio : 0 }}
                    transition={{
                      duration: 0.42,
                      delay: isActive ? idx * 0.04 : 0,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </div>
                <span className="w-11 shrink-0 text-right text-[12px] tabular-nums text-foreground">
                  {tier.done}/{tier.total}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly chart */}
        <div className="mt-5 border-t border-border pt-5">
          <div className="flex items-baseline justify-between gap-2 pb-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
              Monthly totals
            </h2>
            <span className="text-[12.5px] tabular-nums text-muted-foreground">
              {formatMonthLong(activeMonthInfo.yearMonth)}: {formatINR(activeMonthInfo.total)} ({activeMonthInfo.blocks})
            </span>
          </div>

          {chartMonths.length === 0 ? (
            <p className="py-4 text-[14px] text-muted-foreground">
              Your monthly breakdown will appear after you mark your first amount on Challenge.
            </p>
          ) : (
            <div className="flex items-end gap-3 pt-2" role="list" aria-label="Monthly savings totals">
              {chartMonths.map((month, idx) => {
                const ratio = month.total / maxMonthlyTotal
                const isSelected = activeMonthInfo.yearMonth === month.yearMonth
                return (
                  <button
                    key={month.yearMonth}
                    type="button"
                    role="listitem"
                    onClick={() => setSelectedMonth(month.yearMonth)}
                    className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="text-[11px] font-medium tabular-nums text-muted-foreground truncate max-w-full">
                      {formatINR(month.total)}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center">
                      <div className="relative h-full w-full max-w-[38px] overflow-hidden rounded-t-[8px] rounded-b-[3px] bg-tile">
                        <motion.div
                          className="save365-bar absolute inset-x-0 bottom-0 h-full origin-bottom rounded-t-[8px] bg-primary-satin"
                          initial={false}
                          animate={{
                            scaleY: isActive ? Math.max(0.08, ratio) : 0,
                          }}
                          transition={{
                            duration: 0.42,
                            delay: isActive ? idx * 0.05 : 0,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          style={{
                            opacity: isSelected ? 1 : 0.62,
                          }}
                        />
                      </div>
                    </div>
                    <span
                      className={
                        'text-[11px] truncate max-w-full ' +
                        (isSelected ? 'font-semibold text-foreground' : 'text-muted-foreground')
                      }
                    >
                      {formatMonthShort(month.yearMonth)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent history */}
        <div className="mt-5 border-t border-border pt-5">
          <div className="flex items-baseline justify-between pb-2">
            <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
              Recent history
            </h2>
            {stats.history.length > 60 && (
              <span className="text-[12px] text-muted-foreground tabular-nums">
                Showing latest 60 of {stats.history.length}
              </span>
            )}
          </div>

          {recentHistory.length === 0 ? (
            <p className="py-4 text-[14px] text-muted-foreground">
              No saved blocks yet. Tap any amount from ₹1 to ₹365 on Challenge whenever you set money aside.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              <AnimatePresence initial={false}>
                {recentHistory.map((item) => (
                  <motion.li
                    key={`${item.amount}-${item.savedAt}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectEntry(item.amount)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring rounded-lg px-1 -mx-1"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-8 min-w-[46px] items-center justify-center rounded-lg bg-tile px-2 text-[13px] font-semibold tabular-nums text-foreground">
                          ₹{item.amount}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium tabular-nums text-foreground">
                            +{formatINR(item.amount)}
                          </div>
                          <div className="text-[12px] text-muted-foreground">
                            {formatReadableDateTime(item.savedAt, item.localDate)}
                          </div>
                        </div>
                      </div>
                      <span className="text-[12px] text-muted-foreground shrink-0">
                        Details
                      </span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface px-3.5 py-3">
      <div className="text-[12px] text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-[22px] font-semibold tracking-tight tabular-nums text-foreground">
        {value}
      </div>
      <div className="text-[12px] text-muted-foreground tabular-nums">{detail}</div>
    </div>
  )
}
