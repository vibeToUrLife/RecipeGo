'use client'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronUp } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { MAX_PASTED } from '@/lib/recipe/limits'
import { asLink } from '@/lib/recipe/link'
import { isComposing } from '@/lib/ime'
import { useT } from '@/components/i18n-provider'

// The route answers failures with `{ error }` and a non-2xx status. fetch()
// doesn't throw on those, so every response has to be status-checked before it
// can be treated as a recipe.
function isImportedRecipe(v: unknown): v is ImportedRecipe {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return Array.isArray(r.ingredients) && Array.isArray(r.instructions)
}

// Takes a link to a recipe, or the recipe itself as text: a line that opens into
// a box to paste it in. What came back is the form's to use, and to say what
// came of it; what went wrong on the way is said here. Filled in, it's a line
// again, with the text still in it, to check the form against.
export function ImportBar({ onImported }: { onImported: (r: ImportedRecipe) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const t = useT()
  const isLink = asLink(text) !== null
  // Gone from the page, they aren't told on another what came of it.
  const underWay = useRef<AbortController | null>(null)
  useEffect(() => () => underWay.current?.abort(), [])

  async function run() {
    if (!text.trim() || busy) return
    setBusy(true)
    const { signal } = (underWay.current = new AbortController())
    try {
      const res = await fetch('/api/import-recipe', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, MAX_PASTED) }), signal,
      })
      const data: unknown = await res.json().catch(() => null)
      if (signal.aborted) return

      if (!res.ok) {
        // Say what actually went wrong. Rate limiting in particular used to be
        // invisible — the error body was cast to a recipe and cheerfully
        // reported as a success.
        if (res.status === 429) {
          const retry = Number(res.headers.get('Retry-After'))
          toast.error(t('form.importRateLimited', { n: Number.isFinite(retry) && retry > 0 ? retry : 60 }))
        } else if (res.status === 400) {
          toast.error(t('form.importBadUrl'))
        } else if (res.status === 422) {
          toast.error(t('form.importNoRecipe'))
        } else if (res.status !== 401) { // signed out, which components/watch-answers.tsx says
          toast.error(t('form.importFailed'))
        }
        return
      }

      if (!isImportedRecipe(data)) {
        toast.error(t('form.importFailed'))
        return
      }

      // From a page that couldn't be read, its text is the next thing to paste.
      if (!data.needsManualEntry) setOpen(false)
      onImported(data)
    } catch {
      if (!signal.aborted) toast.error(t('form.importFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-aside className="rounded-xl border-2 border-dashed border-primary/30 bg-accent/10">
      <button
        type="button"
        aria-expanded={open}
        // The box has to be there, and given the cursor, within the tap itself
        // for a phone to bring up its keyboard.
        onClick={() => {
          flushSync(() => setOpen(!open))
          box.current?.focus()
        }}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-[0.9375rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 mouse:min-h-10 mouse:text-sm"
      >
        <span className="min-w-0 flex-1 text-muted-foreground">{t('form.importLine')}</span>
        {open ? <ChevronUp className="size-5 shrink-0 text-muted-foreground" /> : <span className="shrink-0 font-semibold text-primary">{busy ? t('form.importing') : t('form.import')}</span>}
      </button>
      {open && (
        <div className="px-3.5 pb-3.5">
          <p id="import-hint" className="mb-3 text-sm text-muted-foreground">{t('form.importHint')}</p>
          <Textarea
            ref={box}
            aria-label={t('form.importPlaceholder')}
            aria-describedby="import-hint"
            className="max-h-48"
            placeholder={t('form.importPlaceholder')}
            value={text}
            onChange={(e) => setText(e.target.value)}
            enterKeyHint={isLink ? 'go' : 'enter'}
            // Enter goes for a link, as it did when there could only be one. In a
            // text it's a new line, and with Ctrl or ⌘ it goes for that as well.
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || isComposing(e) || !(isLink || e.ctrlKey || e.metaKey)) return
              e.preventDefault()
              run()
            }}
          />
          <Button type="button" className="mt-2 w-full sm:w-auto" onClick={run} disabled={busy}>{busy ? t('form.importing') : t('form.import')}</Button>
        </div>
      )}
    </div>
  )
}
