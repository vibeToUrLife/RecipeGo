'use client'
import { useEffect, useRef, useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { MAX_PASTED } from '@/lib/recipe/limits'
import { asLink } from '@/lib/recipe/link'
import { isComposing } from '@/lib/ime'
import { useT } from '@/components/i18n-provider'
import { LinkIcon } from '@/components/icons'

// The route answers failures with `{ error }` and a non-2xx status. fetch()
// doesn't throw on those, so every response has to be status-checked before it
// can be treated as a recipe.
function isImportedRecipe(v: unknown): v is ImportedRecipe {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return Array.isArray(r.ingredients) && Array.isArray(r.instructions)
}

// Takes a link to a recipe, or the recipe itself as text. What came back is the
// form's to use, and to say what came of it; what went wrong on the way is said
// here. The text stays in the box, to check the form against.
export function ImportBar({ onImported }: { onImported: (r: ImportedRecipe) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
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

      onImported(data)
    } catch {
      if (!signal.aborted) toast.error(t('form.importFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-5 rounded-xl border-2 border-dashed border-primary/30 bg-accent/10 p-4">
      <label htmlFor="import-text" className="flex items-center gap-1.5 text-sm font-semibold"><LinkIcon className="text-primary" />{t('form.importTitle')}</label>
      <p id="import-hint" className="mb-3 text-xs text-muted-foreground">
        {t('form.importHint')}
      </p>
      <Textarea
        id="import-text"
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
  )
}
