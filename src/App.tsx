import { AMOUNTS } from '@/domain/amounts'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

// Visual smoke test only. The real ledger and navigation are part of the build brief.
export default function App() {
  const [preview, setPreview] = useState(false)
  return (
    <main className="min-h-dvh bg-[#101413] px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] text-zinc-50">
      <div className="mx-auto max-w-md">
        <header className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight">Save365</h1>
          <Button className="bg-emerald-200 text-zinc-950 hover:bg-emerald-100"
            onClick={() => setPreview(p => !p)}>{preview ? 'Clear preview' : 'Preview ₹50'}</Button>
        </header>
        <p className="mb-4 text-sm text-zinc-300">Template preview only. No savings are recorded.</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(48px,1fr))] gap-1.5 tabular-nums">
          {AMOUNTS.map(n => (
            <div key={n} className={'grid aspect-square place-items-center rounded-xl text-sm font-medium ' +
              (preview && n === 50 ? 'bg-emerald-200 text-zinc-950' : 'bg-[#202725]')}>
              {preview && n === 50 ? '✓ 50' : n}
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
