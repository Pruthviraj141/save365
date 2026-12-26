import { Check, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  normalizeRecipientName,
  type UpiConfig,
  validateUpiId,
} from '@/domain/upi'
import { listInstalledUpiApps, type UpiAppInfo } from '@/platform/upi'

interface UpiSetupSheetProps {
  open: boolean
  mode: 'onboarding' | 'edit'
  initialConfig: UpiConfig
  onOpenChange: (open: boolean) => void
  onSave: (next: {
    vpa: string
    recipientName: string
    preferredPackage: string | null
    preferredAppLabel: string | null
  }) => Promise<boolean>
  onSkip?: () => Promise<void>
}

export function UpiSetupSheet({
  open,
  mode,
  initialConfig,
  onOpenChange,
  onSave,
  onSkip,
}: UpiSetupSheetProps) {
  const formKey = `${open ? 'open' : 'closed'}-${initialConfig.vpa ?? ''}-${initialConfig.recipientName}-${initialConfig.preferredPackage ?? ''}`

  const handleSkipClose = async () => {
    await onSkip?.()
    onOpenChange(false)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && mode === 'onboarding') {
          void handleSkipClose()
          return
        }
        onOpenChange(next)
      }}
    >
      <SheetContent
        side="bottom"
        showCloseButton={mode === 'edit'}
        className="mx-auto max-h-[90dvh] max-w-[540px] rounded-t-[24px] border-x border-t border-border bg-surface p-0 shadow-none"
      >
        <div className="pt-2.5 flex justify-center" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-border" />
        </div>
        <SheetHeader className="px-5 pt-3 pb-3 text-left border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <Smartphone className="size-4" strokeWidth={2.1} />
            </div>
            <div className="min-w-0">
              <SheetTitle className="text-[17px] font-semibold text-foreground">
                {mode === 'onboarding'
                  ? 'Savings account UPI (optional)'
                  : initialConfig.vpa
                    ? 'Edit savings UPI'
                    : 'Add savings UPI'}
              </SheetTitle>
              <SheetDescription className="text-[12.5px] text-muted-foreground">
                Prefill your UPI app whenever you tap an amount.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {open && (
          <UpiSetupForm
            key={formKey}
            mode={mode}
            initialConfig={initialConfig}
            onOpenChange={onOpenChange}
            onSave={onSave}
            onSkip={onSkip}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function UpiSetupForm({
  mode,
  initialConfig,
  onOpenChange,
  onSave,
  onSkip,
}: Omit<UpiSetupSheetProps, 'open'>) {
  const [vpaInput, setVpaInput] = useState(initialConfig.vpa ?? '')
  const [nameInput, setNameInput] = useState(initialConfig.recipientName ?? '')
  const [selectedPkg, setSelectedPkg] = useState<string>(
    initialConfig.preferredPackage ?? '',
  )
  const [apps, setApps] = useState<UpiAppInfo[]>([])
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    let active = true
    void listInstalledUpiApps().then((found) => {
      if (active) setApps(found)
    })
    return () => {
      active = false
    }
  }, [])

  const validation = validateUpiId(vpaInput)
  const cleanName = normalizeRecipientName(nameInput)

  const handleSave = async () => {
    setTouched(true)
    if (!validation.ok) return
    setSaving(true)
    try {
      const matched = apps.find((a) => a.packageName === selectedPkg)
      const ok = await onSave({
        vpa: validation.value,
        recipientName: cleanName,
        preferredPackage: selectedPkg || null,
        preferredAppLabel:
          selectedPkg
            ? (matched?.label ?? initialConfig.preferredAppLabel ?? selectedPkg)
            : null,
      })
      if (ok) {
        onOpenChange(false)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleSkip = async () => {
    setSaving(true)
    try {
      await onSkip?.()
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  const preferredUnavailable =
    Boolean(selectedPkg) &&
    apps.length > 0 &&
    !apps.some((a) => a.packageName === selectedPkg)

  return (
        <div className="save365-scroll max-h-[72dvh] px-5 pt-4 pb-[calc(24px+var(--safe-bottom))] space-y-4">
          <p className="rounded-2xl bg-accent/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-foreground">
            Tapping an amount marks it and opens your UPI app. Transfers aren’t verified by Save365. Undo the mark if you don’t complete the payment.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="upi-vpa" className="text-[13.5px] font-medium text-foreground">
              Savings account UPI ID
            </Label>
            <input
              id="upi-vpa"
              type="text"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="name@bank"
              value={vpaInput}
              onChange={(e) => {
                setVpaInput(e.target.value)
                if (!touched) setTouched(true)
              }}
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-[14.5px] text-foreground placeholder:text-muted-foreground/70 focus:outline-2 focus:outline-ring"
            />
            <p className="text-[12px] text-muted-foreground">
              Destination account that receives savings — not the account being debited.
            </p>
            {touched && !validation.ok && (
              <p className="text-[12px] font-medium text-destructive" role="alert">
                {validation.error}
              </p>
            )}
            {validation.ok && (
              <div className="flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2 text-[12.5px] text-foreground">
                <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />
                <span className="min-w-0 truncate font-medium">
                  {validation.value}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  (format checked only)
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="upi-name" className="text-[13.5px] font-medium text-foreground">
              Recipient name (optional)
            </Label>
            <input
              id="upi-name"
              type="text"
              maxLength={60}
              placeholder="Savings jar"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-[14.5px] text-foreground placeholder:text-muted-foreground/70 focus:outline-2 focus:outline-ring"
            />
            <p className="text-[12px] text-muted-foreground">
              Label only — not bank-verified. Your UPI app displays the real recipient before you pay.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="upi-app" className="text-[13.5px] font-medium text-foreground">
              Preferred UPI app
            </Label>
            <select
              id="upi-app"
              value={selectedPkg}
              onChange={(e) => setSelectedPkg(e.target.value)}
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-[14px] text-foreground focus:outline-2 focus:outline-ring"
            >
              <option value="">Ask every time</option>
              {apps.map((app) => (
                <option key={app.packageName} value={app.packageName}>
                  {app.label}
                </option>
              ))}
              {preferredUnavailable && (
                <option value={selectedPkg}>
                  {initialConfig.preferredAppLabel ?? selectedPkg} (not installed)
                </option>
              )}
            </select>
            {apps.length === 0 && (
              <p className="text-[12px] text-muted-foreground">
                Installed UPI apps appear automatically on Android. You can choose “Ask every time” now.
              </p>
            )}
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <Button
              type="button"
              disabled={!validation.ok || saving}
              onClick={() => void handleSave()}
              className="h-11 w-full rounded-xl bg-primary-satin border-0 text-[14.5px] font-semibold disabled:opacity-45"
            >
              {saving ? 'Saving...' : 'Save UPI ID'}
            </Button>
            {mode === 'onboarding' ? (
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => void handleSkip()}
                className="h-10 w-full rounded-xl text-[14px] text-muted-foreground"
              >
                Skip for now
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => onOpenChange(false)}
                className="h-10 w-full rounded-xl text-[14px] text-muted-foreground"
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
  )
}
