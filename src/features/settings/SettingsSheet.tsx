import { Download, RotateCcw, Upload } from 'lucide-react'
import { useState } from 'react'
import { useLedger } from '@/app/LedgerContext'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { formatINR } from '@/domain/amounts'
import type { ParsedBackupPreview, ThemeMode } from '@/domain/ledger'
import { isNativeAndroid, openNotificationSettings } from '@/platform/nativeBridge'

interface SettingsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNestedOverlayChange: (open: boolean) => void
}

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function SettingsSheet({
  open,
  onOpenChange,
  onNestedOverlayChange,
}: SettingsSheetProps) {
  const {
    ledger,
    stats,
    reminderPermission,
    updateSettings,
    exportBackup,
    pickBackupForRestore,
    confirmRestoreBackup,
    resetAllEntries,
    triggerTestReminder,
  } = useLedger()

  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [restorePreview, setRestorePreview] = useState<ParsedBackupPreview | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const setRestoreOpen = (next: ParsedBackupPreview | null) => {
    setRestorePreview(next)
    onNestedOverlayChange(Boolean(next) || resetOpen)
  }

  const setResetDialogOpen = (next: boolean) => {
    setResetOpen(next)
    onNestedOverlayChange(next || Boolean(restorePreview))
  }

  const handleTheme = async (theme: ThemeMode) => {
    setStatusMessage(null)
    await updateSettings({ theme })
  }

  const handleReminderToggle = async (checked: boolean) => {
    setStatusMessage(null)
    const res = await updateSettings(
      { reminderEnabled: checked },
      { requestPermission: checked },
    )
    if (res.message) setStatusMessage(res.message)
  }

  const handleReminderTime = async (time: string) => {
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) return
    setStatusMessage(null)
    const res = await updateSettings({ reminderTime: time })
    if (res.message) setStatusMessage(res.message)
  }

  const handleTestReminder = async () => {
    setStatusMessage(null)
    const res = await triggerTestReminder()
    setStatusMessage(res.message)
  }

  const handleExport = async () => {
    setBusy(true)
    setStatusMessage(null)
    try {
      const res = await exportBackup()
      if (!res.cancelled) setStatusMessage(res.message)
    } finally {
      setBusy(false)
    }
  }

  const handlePickRestore = async () => {
    setBusy(true)
    setStatusMessage(null)
    try {
      const res = await pickBackupForRestore()
      if (!res.ok) {
        if (!res.cancelled) setStatusMessage(res.message)
        return
      }
      setRestoreOpen(res.preview)
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmRestore = async () => {
    if (!restorePreview) return
    setBusy(true)
    try {
      const ok = await confirmRestoreBackup(restorePreview.ledger)
      setStatusMessage(
        ok
          ? `Restored ${restorePreview.entryCount} blocks (${formatINR(restorePreview.totalAmount)}).`
          : 'Could not restore backup.',
      )
      setRestoreOpen(null)
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmReset = async () => {
    setBusy(true)
    try {
      const ok = await resetAllEntries()
      setStatusMessage(ok ? 'All saved entries cleared. Preferences kept.' : 'Reset failed.')
      setResetDialogOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          showCloseButton={true}
          className="mx-auto max-h-[86dvh] max-w-[540px] rounded-t-[24px] border-x border-t border-border bg-surface p-0 shadow-none"
        >
          <div className="pt-2.5 flex justify-center" aria-hidden="true">
            <div className="h-1 w-10 rounded-full bg-border" />
          </div>
          <SheetHeader className="px-5 pt-3 pb-3 text-left border-b border-border">
            <SheetTitle className="text-[18px] font-semibold text-foreground">
              Settings
            </SheetTitle>
            <SheetDescription className="text-[13px] text-muted-foreground">
              Offline preferences, reminders, and local backup.
            </SheetDescription>
          </SheetHeader>

          <div className="save365-scroll max-h-[70dvh] px-5 pb-[calc(24px+var(--safe-bottom))]">
            {statusMessage && (
              <div
                role="status"
                className="mt-4 rounded-xl bg-tile px-3.5 py-2.5 text-[13px] text-foreground"
              >
                {statusMessage}
              </div>
            )}

            {/* Appearance */}
            <div className="py-5 border-b border-border">
              <div className="text-[14px] font-medium text-foreground mb-3">
                Appearance
              </div>
              <div
                className="grid grid-cols-3 gap-1 rounded-xl bg-tile p-1"
                role="radiogroup"
                aria-label="Theme"
              >
                {THEME_OPTIONS.map((opt) => {
                  const selected = ledger.settings.theme === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => void handleTheme(opt.value)}
                      className={
                        'h-9 rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ' +
                        (selected
                          ? 'bg-surface text-foreground'
                          : 'text-muted-foreground hover:text-foreground')
                      }
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Feedback & Privacy */}
            <div className="divide-y divide-border border-b border-border">
              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <Label htmlFor="pref-haptics" className="text-[14px] font-medium text-foreground">
                    Haptics
                  </Label>
                  <p className="text-[12px] text-muted-foreground">
                    Light vibration when a block is saved.
                  </p>
                </div>
                <Switch
                  id="pref-haptics"
                  checked={ledger.settings.haptics}
                  onCheckedChange={(checked) => void updateSettings({ haptics: checked })}
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <Label htmlFor="pref-privacy" className="text-[14px] font-medium text-foreground">
                    Hide total on widget
                  </Label>
                  <p className="text-[12px] text-muted-foreground">
                    Masks the ₹ amount on your home-screen wide widget.
                  </p>
                </div>
                <Switch
                  id="pref-privacy"
                  checked={ledger.settings.hideWidgetTotal}
                  onCheckedChange={(checked) =>
                    void updateSettings({ hideWidgetTotal: checked })
                  }
                />
              </div>
            </div>

            {/* Daily Reminder */}
            <div className="py-5 border-b border-border space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="pref-reminder" className="text-[14px] font-medium text-foreground">
                      Daily reminder
                    </Label>
                    <span className="rounded-full bg-tile px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {stats.isComplete
                        ? 'Paused (365/365)'
                        : !ledger.settings.reminderEnabled
                          ? 'Off'
                          : reminderPermission === 'denied'
                            ? 'Permission off'
                            : reminderPermission === 'granted'
                              ? 'Active'
                              : 'Ready'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Daily morning reminder at {ledger.settings.reminderTime}: “Good morning! Pick any unmarked amount for today.”
                  </p>
                </div>
                <Switch
                  id="pref-reminder"
                  checked={ledger.settings.reminderEnabled}
                  onCheckedChange={(checked) => void handleReminderToggle(checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="pref-reminder-time" className="text-[14px] text-foreground">
                  Reminder time
                </Label>
                <input
                  id="pref-reminder-time"
                  type="time"
                  value={ledger.settings.reminderTime}
                  onChange={(e) => void handleReminderTime(e.target.value)}
                  className="h-10 rounded-xl border border-border bg-background px-3 text-[14px] tabular-nums text-foreground focus:outline-2 focus:outline-ring"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['07:30', '08:00', '09:00', '20:00'] as const).map((preset) => {
                  const active = ledger.settings.reminderTime === preset
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void handleReminderTime(preset)}
                      className={
                        'h-8 rounded-lg border px-2.5 text-[12px] font-medium tabular-nums transition-colors ' +
                        (active
                          ? 'border-transparent bg-primary-satin'
                          : 'border-border bg-transparent text-muted-foreground hover:text-foreground')
                      }
                    >
                      {preset}
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl border-border bg-transparent text-foreground"
                  onClick={() => void handleTestReminder()}
                >
                  Test reminder
                </Button>
                {isNativeAndroid() && reminderPermission === 'denied' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-xl border-border bg-transparent text-foreground"
                    onClick={() => void openNotificationSettings()}
                  >
                    Notification settings
                  </Button>
                )}
              </div>

              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Uses Android’s inexact daily scheduler without exact-alarm permission. Battery optimization, force-stop, or Doze mode may delay delivery. Automatically paused once all 365 blocks are saved.
              </p>
            </div>

            {/* Backup & Reset */}
            <div className="pt-5 space-y-3">
              <div className="text-[14px] font-medium text-foreground">
                Local backup & data
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleExport()}
                  className="h-11 justify-center gap-2 rounded-xl border-border bg-transparent text-foreground"
                >
                  <Download className="size-4" />
                  Export
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handlePickRestore()}
                  className="h-11 justify-center gap-2 rounded-xl border-border bg-transparent text-foreground"
                >
                  <Upload className="size-4" />
                  Restore
                </Button>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy || stats.completedCount === 0}
                onClick={() => setResetDialogOpen(true)}
                className="h-11 w-full justify-center gap-2 rounded-xl border-border bg-transparent text-destructive hover:bg-muted hover:text-destructive"
              >
                <RotateCcw className="size-4" />
                Reset saved entries
              </Button>
              <p className="text-[12px] text-muted-foreground">
                Everything stays strictly on this device. Export a backup before uninstalling or switching phones.
              </p>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Restore Preview Confirmation */}
      <AlertDialog
        open={Boolean(restorePreview)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRestoreOpen(null)
        }}
      >
        <AlertDialogContent className="rounded-[22px] border border-border bg-surface p-5 shadow-none ring-0">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-semibold text-foreground">
              Restore this backup?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              {restorePreview
                ? `Found ${restorePreview.entryCount} saved blocks totaling ${formatINR(restorePreview.totalAmount)}. Restoring will replace your current local ledger.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-2 -mx-5 -mb-5 rounded-b-[22px] border-t border-border bg-transparent p-4">
            <AlertDialogCancel className="h-10 rounded-xl border-border bg-transparent text-foreground">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmRestore()
              }}
              className="h-10 rounded-xl bg-primary text-primary-foreground"
            >
              {busy ? 'Restoring...' : 'Replace ledger'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Entries Confirmation */}
      <AlertDialog open={resetOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent className="rounded-[22px] border border-border bg-surface p-5 shadow-none ring-0">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-semibold text-foreground">
              Reset all saved entries?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              This clears all {stats.completedCount} saved blocks ({formatINR(stats.totalSaved)}). Your theme, reminder, and privacy preferences will be kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void handleExport()}
              className="h-9 w-full justify-center gap-2 rounded-xl border-border bg-transparent text-foreground"
            >
              <Download className="size-4" />
              Export backup first
            </Button>
          </div>
          <AlertDialogFooter className="mt-2 -mx-5 -mb-5 rounded-b-[22px] border-t border-border bg-transparent p-4">
            <AlertDialogCancel className="h-10 rounded-xl border-border bg-transparent text-foreground">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmReset()
              }}
              className="h-10 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? 'Resetting...' : 'Reset entries'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

