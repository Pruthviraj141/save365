import { Check, ImagePlus, QrCode, Smartphone, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
  type UpiHandoffMode,
  validateUpiId,
} from '@/domain/upi'
import {
  convertAndValidateQrFile,
  deletePersonalQrImage,
  generateDynamicUpiQrDataUrl,
  listInstalledUpiApps,
  loadPersonalQrDataUrl,
  savePersonalQrImage,
  type UpiAppInfo,
} from '@/platform/upi'

interface UpiSetupSheetProps {
  open: boolean
  mode: 'onboarding' | 'edit'
  initialConfig: UpiConfig
  onOpenChange: (open: boolean) => void
  onSave: (next: {
    vpa: string | null
    recipientName: string
    preferredPackage: string | null
    preferredAppLabel: string | null
    qrSaved: boolean
    handoffMode: UpiHandoffMode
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
  const formKey = `${open ? 'open' : 'closed'}-${initialConfig.vpa ?? ''}-${initialConfig.qrSaved ? '1' : '0'}-${initialConfig.preferredPackage ?? ''}`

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
        className="mx-auto max-h-[92dvh] max-w-[540px] rounded-t-[24px] border-x border-t border-border bg-surface p-0 shadow-none"
      >
        <div className="pt-2.5 flex justify-center" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-border" />
        </div>
        <SheetHeader className="px-5 pt-3 pb-3 text-left border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <QrCode className="size-4" strokeWidth={2.1} />
            </div>
            <div className="min-w-0">
              <SheetTitle className="text-[17px] font-semibold text-foreground">
                {mode === 'onboarding'
                  ? 'Savings UPI & QR setup (optional)'
                  : initialConfig.vpa || initialConfig.qrSaved
                    ? 'Edit savings UPI & QR'
                    : 'Add savings UPI & QR'}
              </SheetTitle>
              <SheetDescription className="text-[12.5px] text-muted-foreground">
                Generates a dynamic ₹ QR and shares it straight to Paytm or GPay.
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
  const [handoffMode, setHandoffMode] = useState<UpiHandoffMode>(
    initialConfig.handoffMode ?? 'qr-share',
  )
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [pendingQrBase64, setPendingQrBase64] = useState<string | null>(null)
  const [qrRemoved, setQrRemoved] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)
  const [dynamicPreviewUrl, setDynamicPreviewUrl] = useState<string | null>(null)
  const [apps, setApps] = useState<UpiAppInfo[]>([])
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let active = true
    void listInstalledUpiApps().then((found) => {
      if (active) setApps(found)
    })
    if (initialConfig.qrSaved) {
      void loadPersonalQrDataUrl().then((url) => {
        if (active && url) setQrDataUrl(url)
      })
    }
    return () => {
      active = false
    }
  }, [initialConfig.qrSaved])

  const validation = validateUpiId(vpaInput)
  const cleanName = normalizeRecipientName(nameInput)
  const hasQr = Boolean(qrDataUrl) && !qrRemoved

  useEffect(() => {
    let active = true
    if (!validation.ok) {
      return
    }
    void generateDynamicUpiQrDataUrl({
      vpa: validation.value,
      amount: 50,
    }).then((url) => {
      if (active) setDynamicPreviewUrl(url)
    })
    return () => {
      active = false
    }
  }, [validation.ok, validation.value])

  const handlePickQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setQrError(null)
    const processed = await convertAndValidateQrFile(file)
    if (!processed.ok) {
      setQrError(processed.error)
      return
    }
    setQrDataUrl(processed.dataUrl)
    setPendingQrBase64(processed.base64Png)
    setQrRemoved(false)
  }

  const handleRemoveQr = () => {
    setQrDataUrl(null)
    setPendingQrBase64(null)
    setQrRemoved(true)
    setQrError(null)
  }

  // Require both valid UPI ID and QR code image for complete GPay/Paytm readiness
  const canSave = validation.ok && hasQr

  const handleSave = async () => {
    setTouched(true)
    if (!canSave) {
      if (!hasQr) setQrError('Upload your personal savings QR image to continue.')
      return
    }
    setSaving(true)
    try {
      if (pendingQrBase64) {
        const stored = await savePersonalQrImage(pendingQrBase64)
        if (!stored) {
          setQrError('Could not save QR image locally. Try a smaller PNG/JPG.')
          return
        }
      } else if (qrRemoved) {
        await deletePersonalQrImage()
      }

      const matched = apps.find((a) => a.packageName === selectedPkg)
      const ok = await onSave({
        vpa: validation.value,
        recipientName: cleanName,
        preferredPackage: selectedPkg || null,
        preferredAppLabel: selectedPkg
          ? (matched?.label ?? initialConfig.preferredAppLabel ?? selectedPkg)
          : null,
        qrSaved: hasQr,
        handoffMode,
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
    <div className="save365-scroll max-h-[75dvh] px-5 pt-4 pb-[calc(24px+var(--safe-bottom))] space-y-4">
      <p className="rounded-2xl bg-accent/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-foreground">
        Tapping an amount marks it and shares a minimal <span className="font-semibold">pa / am / cu=INR</span> QR straight to your UPI app (avoiding spam warnings on Paytm &amp; GPay). Transfers aren’t verified by Save365 — Undo if you don’t pay.
      </p>

      {/* 1. Savings UPI ID */}
      <div className="space-y-1.5">
        <Label htmlFor="upi-vpa" className="text-[13.5px] font-medium text-foreground">
          1. Savings account UPI ID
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
          Used to generate exact-amount QRs (e.g. ₹50.00) offline. Destination only.
        </p>
        {touched && !validation.ok && (
          <p className="text-[12px] font-medium text-destructive" role="alert">
            {validation.error}
          </p>
        )}
        {validation.ok && (
          <div className="flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2 text-[12px] text-foreground">
            <Check className="size-3.5 shrink-0 text-primary" strokeWidth={2.5} />
            <span className="min-w-0 truncate font-medium">{validation.value}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              (format checked)
            </span>
          </div>
        )}
      </div>

      {/* 2. Personal QR Code Upload */}
      <div className="space-y-2">
        <Label className="text-[13.5px] font-medium text-foreground">
          2. Your savings QR code image
        </Label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void handlePickQr(e)}
          className="hidden"
        />

        {hasQr && qrDataUrl ? (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-background p-3">
            <img
              src={qrDataUrl}
              alt="Saved personal UPI QR preview"
              className="size-16 shrink-0 rounded-xl border border-border bg-white object-contain p-1"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[13px] font-medium text-foreground">
                Personal QR saved privately
              </div>
              <p className="text-[11.5px] text-muted-foreground">
                Stored only on this device. Metadata stripped on upload.
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 rounded-lg border-border text-[12px]"
                >
                  Replace
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveQr}
                  className="h-8 rounded-lg border-border text-[12px] text-destructive"
                >
                  <Trash2 className="size-3.5 mr-1" />
                  Remove
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-input bg-background px-4 py-4 text-[13.5px] font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ImagePlus className="size-4 text-primary" />
            Upload QR from Gallery (PNG / JPG)
          </button>
        )}

        {qrError && (
          <p className="text-[12px] font-medium text-destructive" role="alert">
            {qrError}
          </p>
        )}
      </div>

      {/* Live dynamic ₹50 QR preview when VPA is valid */}
      {validation.ok && dynamicPreviewUrl && (
        <div className="flex items-center gap-3 rounded-2xl bg-muted/70 p-3">
          <img
            src={dynamicPreviewUrl}
            alt="Sample ₹50 dynamic QR preview"
            className="size-14 shrink-0 rounded-lg bg-white p-1"
          />
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold text-foreground">
              Dynamic ₹50 QR preview
            </div>
            <p className="text-[11.5px] text-muted-foreground">
              Encodes only pa, am=50.00 &amp; cu=INR (no merchant note or fake ID).
            </p>
          </div>
        </div>
      )}

      {/* Optional display label */}
      <div className="space-y-1.5">
        <Label htmlFor="upi-name" className="text-[13.5px] font-medium text-foreground">
          Label (optional)
        </Label>
        <input
          id="upi-name"
          type="text"
          maxLength={60}
          placeholder="Savings jar"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          className="h-10 w-full rounded-xl border border-input bg-background px-3.5 text-[14px] text-foreground placeholder:text-muted-foreground/70 focus:outline-2 focus:outline-ring"
        />
      </div>

      {/* Handoff Mode */}
      <div className="space-y-1.5">
        <Label className="text-[13.5px] font-medium text-foreground">
          Handoff method
        </Label>
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1">
          {(
            [
              { value: 'qr-share', label: 'Share ₹ QR' },
              { value: 'direct-link', label: 'Minimal link' },
            ] as const
          ).map((opt) => {
            const active = handoffMode === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setHandoffMode(opt.value)}
                className={
                  'h-9 rounded-lg text-[12.5px] font-semibold transition-colors ' +
                  (active
                    ? 'bg-primary-satin'
                    : 'text-muted-foreground hover:text-foreground')
                }
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Preferred UPI App */}
      <div className="space-y-1.5">
        <Label htmlFor="upi-app" className="text-[13.5px] font-medium text-foreground flex items-center gap-1.5">
          <Smartphone className="size-3.5 text-primary" />
          Preferred app (Paytm / GPay)
        </Label>
        <select
          id="upi-app"
          value={selectedPkg}
          onChange={(e) => setSelectedPkg(e.target.value)}
          className="h-11 w-full rounded-xl border border-input bg-background px-3 text-[14px] text-foreground focus:outline-2 focus:outline-ring"
        >
          <option value="">Ask every time (Share sheet)</option>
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
          <p className="text-[11.5px] text-muted-foreground">
            Installed payment apps (Paytm, GPay, PhonePe) appear automatically on Android.
          </p>
        )}
      </div>

      <div className="pt-2 flex flex-col gap-2">
        <Button
          type="button"
          disabled={!canSave || saving}
          onClick={() => void handleSave()}
          className="h-11 w-full rounded-xl bg-primary-satin border-0 text-[14.5px] font-semibold disabled:opacity-45"
        >
          {saving ? 'Saving...' : 'Save UPI & QR'}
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
