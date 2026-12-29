'use client'
import { useMemo, useOptimistic, useState } from 'react'
import Link from 'next/link'
import { Plus, X, Check, ChevronRight } from 'lucide-react'
import { setPantryItemAction, setPantryAmountAction } from '@/app/cook/actions'
import { matchRecipes, MAX_AMOUNT, normalizeIng, type AtHome, type RecipeIngredients } from '@/lib/cook/match'
import { attempt, type Answer } from '@/lib/attempt'
import { useRequest } from '@/lib/use-request'
import { isComposing } from '@/lib/ime'
import { BringMine } from '@/components/bring-mine'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLocale, useT } from '@/components/i18n-provider'
import { AlmostIcon, BasketIcon, InfoIcon } from '@/components/icons'

// \b takes only a to z for letters: it would have "Baker'S Yeast" and "CrèMe".
function titleCase(s: string) {
  return s.replace(/(^|[^\p{L}\p{M}\p{N}'’])\p{L}/gu, (start) => start.toUpperCase())
}

function CountBadge({ children, tone = 'primary' }: { children: React.ReactNode; tone?: 'primary' | 'secondary' | 'accent' }) {
  const tones = { primary: 'bg-primary/10', secondary: 'bg-secondary/15', accent: 'bg-accent/25' }
  return (
    <span className={`inline-flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold text-foreground ${tones[tone]}`}>
      {children}
    </span>
  )
}

export function CookPlanner({
  recipes,
  universe,
  atHome,
  roomId = null,
  mine = [],
}: {
  recipes: RecipeIngredients[]
  universe: string[]
  // What there is at home: in a room, what its members share; else your own.
  atHome: AtHome[]
  roomId?: string | null
  // In a room, what's on your own list, to put in with the room's.
  mine?: AtHome[]
}) {
  const t = useT()
  const locale = useLocale()
  // normalized name -> free-text amount ('' = no amount noted)
  const saved = useMemo(() => new Map(atHome.map((i) => [normalizeIng(i.name), i.amount ?? ''])), [atHome])
  // A change shows at once, over what the server last said, till it says so too:
  // in a room, what the others change comes in meanwhile. (null: it's gone.)
  const [have, change] = useOptimistic(saved, (now, changes: [key: string, amount: string | null][]) => {
    const next = new Map(now)
    for (const [key, amount] of changes) {
      if (amount === null) next.delete(key)
      else next.set(key, amount)
    }
    return next
  })
  const [typed, setTyped] = useState({ name: '', amount: '' })
  const [, start] = useRequest()

  // normalized name -> nice display label (recipe casing if known, else title-cased)
  const displayOf = useMemo(() => {
    const m = new Map<string, string>()
    for (const label of universe) m.set(normalizeIng(label), label)
    return (n: string) => m.get(n) ?? titleCase(n)
  }, [universe])

  // Matching depends only on WHICH ingredients you have, not their amounts, so
  // editing an amount doesn't re-run the match.
  const haveKeysStr = useMemo(() => [...have.keys()].sort().join('\n'), [have])
  const { ready, almost } = useMemo(
    () => matchRecipes(recipes, haveKeysStr ? haveKeysStr.split('\n') : [], locale),
    [recipes, haveKeysStr, locale],
  )

  function save(changes: [key: string, amount: string | null][], run: () => Promise<Answer>, failed?: () => void) {
    start(async () => {
      change(changes)
      if (!(await attempt(run, t('cook.saveFailed')))) failed?.()
    })
  }

  function setAmount(key: string, amount: string, failed?: () => void) {
    save([[key, amount]], () => setPantryAmountAction(roomId, key, amount), failed)
  }

  function add(name: string, amount = '', failed?: () => void) {
    const key = normalizeIng(name)
    if (amount) setAmount(key, amount, failed)
    // What's there already stays, with the amount noted.
    else if (!have.has(key)) save([[key, '']], () => setPantryItemAction(roomId, key, true), failed)
  }

  function onAdd() {
    const name = typed.name.trim()
    if (!name) return
    setTyped({ name: '', amount: '' })
    // Put back if it couldn't be saved, unless the next is being typed already.
    add(name, typed.amount.trim(), () => setTyped((now) => (now.name || now.amount ? now : typed)))
  }

  const haveList = [...have.keys()].sort((a, b) => displayOf(a).localeCompare(displayOf(b), locale))
  const suggestions = universe.filter((label) => !have.has(normalizeIng(label)))

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
      {/* LEFT: your ingredients */}
      <div className="space-y-6">
      {/* Your ingredients — type to add (always available) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-serif text-lg text-primary">
            <BasketIcon className="size-5" /> {t(roomId ? 'cook.roomIngredients' : 'cook.myIngredients')} <CountBadge>{have.size}</CountBadge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input
              value={typed.name}
              onChange={(e) => setTyped({ ...typed, name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isComposing(e)) {
                  e.preventDefault()
                  onAdd()
                }
              }}
              placeholder={t('cook.addPlaceholder')}
              className="min-w-[10rem] flex-1"
            />
            <Input
              value={typed.amount}
              onChange={(e) => setTyped({ ...typed, amount: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isComposing(e)) {
                  e.preventDefault()
                  onAdd()
                }
              }}
              placeholder={t('cook.amountPlaceholder')}
              maxLength={MAX_AMOUNT}
              aria-label={t('cook.amountPlaceholder')}
              className="w-32"
            />
            <Button type="button" onClick={onAdd} className="shrink-0">
              <Plus className="size-4" /> {t('common.add')}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground"><InfoIcon className="mr-1" />{t('cook.amountNote')}</p>
          {roomId && <BringMine roomId={roomId} mine={mine.filter((i) => !have.has(normalizeIng(i.name)))} displayOf={displayOf} save={save} />}
          {haveList.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('cook.haveHint')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {haveList.map((key) => (
                <div key={key} className="flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5">
                  <span className="flex-1 truncate text-sm font-medium">{displayOf(key)}</span>
                  <AmountField amount={have.get(key)!} label={t('cook.amountAria', { name: displayOf(key) })} onSave={(amount, failed) => setAmount(key, amount, failed)} />
                  <button
                    type="button"
                    onClick={() => save([[key, null]], () => setPantryItemAction(roomId, key, false))}
                    aria-label={t('cook.removeAria', { name: displayOf(key) })}
                    className="relative shrink-0 text-muted-foreground transition after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-destructive"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick add — exact ingredient names from your recipes (ensures matches) */}
      {suggestions.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('cook.quickAdd')}
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => add(label)}
                className="inline-flex max-w-full items-center gap-1 rounded-2xl border border-dashed border-primary/40 bg-background px-3 py-1 text-left text-sm wrap-anywhere text-foreground transition hover:border-primary hover:bg-accent/15"
              >
                <Plus className="size-3.5 shrink-0 text-primary" /> {label}
              </button>
            ))}
          </div>
        </div>
      )}
      </div>

      {/* RIGHT: what you can cook */}
      <div className="space-y-6">
      {/* Matches */}
      {recipes.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {t('cook.noRecipes')}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Ready to cook */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-secondary/15 text-secondary">
                <Check className="size-4" />
              </span>
              <h2 className="font-serif text-lg text-primary">{t('cook.ready')}</h2>
              <CountBadge tone="secondary">{ready.length}</CountBadge>
            </div>
            {ready.length === 0 ? (
              <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                {t('cook.readyEmpty')}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ready.map((r) => (
                  <Link
                    key={r.id}
                    href={`/recipes/${r.id}`}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-secondary/30 bg-secondary/5 px-4 py-3 transition hover:border-secondary/60 hover:bg-secondary/10 hover:shadow-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Check className="size-4 shrink-0 text-secondary" />
                      <span className="truncate font-medium">{r.title}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {t('cook.items', { n: r.total })}
                      <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Almost there */}
          {almost.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-full bg-accent/25 text-accent" aria-hidden>
                  <AlmostIcon className="size-4" />
                </span>
                <h2 className="font-serif text-lg text-primary">{t('cook.almost')}</h2>
                <CountBadge tone="accent">{almost.length}</CountBadge>
              </div>
              <div className="space-y-2">
                {almost.map((r) => (
                  <Link
                    key={r.id}
                    href={`/recipes/${r.id}`}
                    className="group block rounded-xl border bg-card px-4 py-3 transition hover:border-accent/50 hover:bg-accent/5 hover:shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{r.title}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">{t('cook.stillNeed')}</span>
                      {r.missing.map((m) => (
                        <span key={m} className="max-w-full rounded-2xl bg-accent/20 px-2 py-0.5 text-xs font-medium wrap-anywhere text-foreground">
                          {displayOf(m)}
                        </span>
                      ))}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      </div>
    </div>
  )
}

// How much there is of something, written over in place, and saved on leaving the
// field or with Enter. Till then it keeps what's typed, whatever others note.
function AmountField({ amount, label, onSave }: { amount: string; label: string; onSave: (amount: string, failed: () => void) => void }) {
  const t = useT()
  const [typed, setTyped] = useState<string | null>(null)

  function done() {
    if (typed === null) return
    setTyped(null)
    const clean = typed.trim()
    // One that couldn't be saved is still there to try again.
    if (clean !== amount) onSave(clean, () => setTyped((now) => now ?? typed))
  }

  return (
    <Input
      value={typed ?? amount}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !isComposing(e)) {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
      placeholder={t('cook.amountPlaceholder')}
      maxLength={MAX_AMOUNT}
      aria-label={label}
      className="h-8 w-28 text-sm"
    />
  )
}
