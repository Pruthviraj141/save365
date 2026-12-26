import { Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { formatINR } from '@/domain/amounts'
import { formatReadableDateTime } from '@/domain/dates'
import type { LedgerEntry } from '@/domain/ledger'

interface EntryDetailSheetProps {
  amount: number | null
  entry: LedgerEntry | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirmRemove: (amount: number, savedAt: string) => Promise<void>
  confirmOpen: boolean
  onConfirmOpenChange: (open: boolean) => void
}

export function EntryDetailSheet({
  amount,
  entry,
  open,
  onOpenChange,
  onConfirmRemove,
  confirmOpen,
  onConfirmOpenChange,
}: EntryDetailSheetProps) {
  const [removing, setRemoving] = useState(false)

  const handleRemove = async () => {
    if (amount === null || !entry) return
    setRemoving(true)
    try {
      await onConfirmRemove(amount, entry.savedAt)
      onConfirmOpenChange(false)
      onOpenChange(false)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <>
      <Sheet open={open && amount !== null && Boolean(entry)} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="mx-auto max-w-[540px] rounded-t-[24px] border-x border-t border-border bg-surface px-5 pt-3 pb-[calc(20px+var(--safe-bottom))] shadow-none"
        >
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
          <SheetHeader className="p-0 text-left">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-tile-completed text-tile-completed-foreground">
                <Check className="size-5" strokeWidth={2.4} />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {amount !== null ? formatINR(amount) : ''}
                </SheetTitle>
                <SheetDescription className="text-sm text-muted-foreground">
                  {entry ? `Saved ${formatReadableDateTime(entry.savedAt, entry.localDate)}` : ''}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="mt-6 border-t border-border pt-4 flex flex-col gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full justify-center gap-2 rounded-xl border-border bg-transparent text-destructive hover:bg-muted hover:text-destructive"
              onClick={() => onConfirmOpenChange(true)}
            >
              <Trash2 className="size-4" />
              Remove saved block
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 w-full rounded-xl text-foreground"
              onClick={() => onOpenChange(false)}
            >
              Done
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={onConfirmOpenChange}>
        <AlertDialogContent className="rounded-[22px] border border-border bg-surface p-5 shadow-none ring-0">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-semibold text-foreground">
              Remove {amount !== null ? formatINR(amount) : 'entry'}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              This block will return to available and your totals will update. You can mark it again on any date.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-2 -mx-5 -mb-5 rounded-b-[22px] border-t border-border bg-transparent p-4">
            <AlertDialogCancel className="h-10 rounded-xl border-border bg-transparent text-foreground">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={removing}
              onClick={(e) => {
                e.preventDefault()
                void handleRemove()
              }}
              className="h-10 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removing ? 'Removing...' : 'Remove'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

