'use client'
import { useEffect, useMemo, useOptimistic, useRef, useState, type ClipboardEvent, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { ArrowDown, Check, ChevronRight, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { addTypedAction, setPantryAmountAction, usedUpAction } from '@/app/cook/actions'
import { addMissingAction } from '@/app/shopping-list/actions'
import { capital, homeThings, isOneOf, keyOf, kitchen, matchRecipes, MAX_AMOUNT, normalizeIng, notThere, type CookMatch, type CookRecipe, type HomeRow, type HomeThing, type Idea } from '@/lib/cook/match'
import { MAX_TYPED, typedThings } from '@/lib/cook/typed'
import { attempt, type Answer } from '@/lib/attempt'
import { byName } from '@/lib/by-name'
import { keptLooks, useKeptLook } from '@/lib/kept-look'
import { listPath } from '@/lib/nav-pages'
import { keepForOffline } from '@/lib/offline-list'
import { useKeyboardUp } from '@/lib/use-keyboard-up'
import { useRequest } from '@/lib/use-request'
import { useScrollKept } from '@/lib/use-scroll-kept'
import { isComposing } from '@/lib/ime'
import { cn } from '@/lib/utils'
import { BringMine } from '@/components/bring-mine'
import { PILL } from '@/components/chip'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLocale, useT } from '@/components/i18n-provider'
import { AlmostIcon, BasketIcon, CartIcon, InfoIcon } from '@/components/icons'
import { RecipeThumb } from '@/components/recipe-photo'

// A thing at home, under its normalized name, as it's to be; null: it's gone.
type Change = [key: string, row: HomeRow | null]

type Kind = 'ready' | 'almost' | 'more'
// How many of each kind of match show to begin with, and how many more each time.
const FIRST = 10, NEXT = 20
// Up to this many things at home, there are more on offer to be added with a tap.
const FEW = 12
// Two taps closer together than this are one that hit twice. Where the first has
// put something else in that place, the second isn't meant for it.
const TWICE_MS = 300
// How the page was looked at last: what's picked of what's at home, by name, and
// how many matches show where that's more than the first few.
interface Look { picked: string[]; shown: Partial<Record<Kind, number>> }
export const looks = keptLooks<Look>({ picked: [], shown: {} })

function CountBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tracking-normal text-muted-foreground">
      {children}
    </span>
  )
}

export function CookPlanner({
  recipes,
  hasRecipes,
  ideas,
  atHome,
  listed = {},
  roomId = null,
  mine = [],
}: {
  recipes: CookRecipe[]
  // Whether there are any at all: one with no ingredients isn't among them.
  hasRecipes: boolean
  // What the recipes take, the most used first, to say it's at home with a tap.
  ideas: Idea[]
  // What there is at home: in a room, what its members share; else your own.
  atHome: HomeRow[]
  // What's on the shopping list for each recipe, by its id (listedFor).
  listed?: Record<string, string[]>
  roomId?: string | null
  // In a room, what's on your own list, to put in with the room's.
  mine?: HomeRow[]
}) {
  const t = useT()
  const locale = useLocale()
  const saved = useMemo(() => new Map(atHome.map((row) => [normalizeIng(row.name), row])), [atHome])
  // A change shows at once, over what the server last said, till it says so too:
  // in a room, what the others change comes in meanwhile.
  const [have, change] = useOptimistic(saved, (now, changes: Change[]) => {
    const next = new Map(now)
    for (const [key, row] of changes) {
      if (row === null) next.delete(key)
      else next.set(key, row)
    }
    return next
  })
  const [look, setLook] = useKeptLook(looks, roomId)
  const [editing, setEditing] = useState(false)
  if (editing && have.size === 0) setEditing(false)
  const lastGone = useRef(-TWICE_MS)
  const [, start] = useRequest()
  const results = useRef<HTMLDivElement>(null)
  useScrollKept()

  const { things, picked, found } = useMemo(() => {
    const inOrder = byName(locale)
    const things = homeThings(have.values()).sort((a, b) => inOrder(a.name, b.name))
    const picked = things.filter((thing) => isPicked(thing, look.picked))
    return { things, picked, found: matchRecipes(recipes, things, picked, locale) }
  }, [have, look.picked, recipes, locale])

  function save(changes: Change[], run: () => Promise<Answer>, failed?: () => void) {
    start(async () => {
      change(changes)
      if (!(await attempt(run, t('cook.saveFailed')))) failed?.()
    })
  }

  // What's just been added is what they want to cook with: it's picked as well.
  // Which things are in what's typed, and which food each is, the server says. Till
  // then it's shown as it looks to be, with no foods unless it's one of the recipes'.
  function add(typed: string, failed: () => void) {
    const rows = typedThings(typed).map(({ name, amount }): HomeRow => {
      const key = normalizeIng(name), had = have.get(key)
      const foods = ideas.filter((idea) => normalizeIng(idea.name) === key).map((idea) => idea.food)
      return had ? { ...had, amount: amount ?? had.amount } : { name: key, amount, short: capital(name), foods, keys: [foods[0] ?? key] }
    })
    const pickAll = (names: string[]) => setLook((now) => ({ picked: [...new Set([...now.picked, ...names])], shown: {} }))
    pickAll(rows.map((row) => row.name))
    const changed = rows.filter((row) => row.amount !== have.get(row.name)?.amount)
    if (changed.length === 0) return
    save(changed.map((row) => [row.name, row]), async () => {
      const answer = await addTypedAction(roomId, typed)
      const others = (answer.names ?? []).filter((name) => !rows.some((row) => row.name === name))
      if (others.length > 0) pickAll(others)
      return answer
    }, failed)
  }

  function pick(thing: HomeThing) {
    setLook((now) => ({
      picked: isPicked(thing, now.picked) ? now.picked.filter((name) => !thing.names.includes(name)) : [...now.picked, thing.names[0]],
      shown: {},
    }))
  }

  // Once it's gone the next one is in its place, for a tap that hit twice to take
  // off as well.
  function takeOff(name: string, at: number) {
    if (at - lastGone.current < TWICE_MS) return
    lastGone.current = at
    save([[name, null]], () => usedUpAction(roomId, [name]))
  }

  const matches = found.ready.length + found.almost.length + found.more.length
  const wouldDo = kitchen(things.flatMap((thing) => thing.foods))
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            {t(roomId ? 'cook.roomIngredients' : 'cook.myIngredients')} <CountBadge>{things.length}</CountBadge>
          </CardTitle>
          {have.size > 0 && (
            <CardAction className="self-auto">
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(!editing)}>{t(editing ? 'cook.editDone' : 'common.edit')}</Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Once there's something, fewer: what can be cooked is to be seen as well. */}
          <AddToHome ideas={ideas} isThere={({ food }) => isOneOf(food, things)} isOfUse={({ food }) => !wouldDo([food])} offer={things.length === 0 ? 8 : things.length < FEW ? 4 : 0} searchOnly={editing} onAdd={add} />
          {editing ? (
            <ul className="-mb-1.5 divide-y">
              {things.flatMap((thing) => thing.names).map((name) => have.get(name)!).map((row) => (
                <li key={row.name} className="flex items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1 text-base font-medium wrap-anywhere mouse:text-sm">{capital(row.name)}</span>
                  <AmountField
                    amount={row.amount ?? ''}
                    label={t('cook.amountAria', { name: capital(row.name) })}
                    onSave={(amount, failed) => save([[row.name, { ...row, amount: amount || null }]], () => setPantryAmountAction(roomId, row.name, amount), failed)}
                  />
                  <button
                    type="button"
                    onClick={(e) => takeOff(row.name, e.timeStamp)}
                    aria-label={t('cook.removeAria', { name: capital(row.name) })}
                    className="relative ml-1 shrink-0 rounded-full text-muted-foreground transition-colors outline-none after:absolute after:-inset-3.5 after:-right-4 after:-left-2 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              {roomId && <BringMine roomId={roomId} mine={notThere(mine, things)} save={save} />}
              {things.length > 0 && (
                <div role="group" aria-label={t('cook.pickHint')} className="flex flex-wrap gap-2">
                  {things.map((thing) => {
                    const on = picked.includes(thing)
                    return (
                      <button
                        key={thing.names[0]}
                        type="button"
                        aria-pressed={on}
                        onClick={() => pick(thing)}
                        className={cn(
                          PILL,
                          on ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-accent',
                        )}
                      >
                        {thing.name}{thing.amount && <span className={cn('ml-1.5 text-sm mouse:text-xs', !on && 'text-muted-foreground')}>{thing.amount}</span>}
                      </button>
                    )
                  })}
                </div>
              )}
              {/* Below what's tapped, so that stays where it is when these go. */}
              {picked.length === 0 && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  {things.length > 0 && recipes.length > 0 && <p>{t('cook.pickHint')}</p>}
                  <p><InfoIcon className="mr-1" />{t('cook.staplesNote')}</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div ref={results} tabIndex={-1} className="space-y-6 outline-none">
        {recipes.length === 0 ? (
          <div className="space-y-4 rounded-2xl bg-card p-10 text-center">
            <p className="text-sm text-muted-foreground">{t(hasRecipes ? 'cook.noIngredients' : 'cook.noRecipes')}</p>
            <Button asChild><Link href={roomId ? `/recipes/new?room=${roomId}` : '/recipes/new'}><Plus /> {t('lib.addRecipe')}</Link></Button>
          </div>
        ) : things.length === 0 ? (
          <Hint>{t('cook.start')}</Hint>
        ) : (
          <>
            {picked.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-sm wrap-anywhere text-muted-foreground">{t('cook.using', { names: picked.map((thing) => thing.name).join(t('common.comma')) })}</p>
                <Button type="button" variant="secondary" size="sm" onClick={() => setLook({ picked: [], shown: {} })}>{t('cook.showAll')}</Button>
              </div>
            )}
            {matches === 0 && <Hint>{t(picked.some((thing) => thing.foods.length === 0) ? 'cook.looking' : 'cook.nothing')}</Hint>}
            {(['ready', 'almost', 'more'] as const).map((kind) => (
              <Matches
                key={kind}
                kind={kind}
                matches={found[kind]}
                shown={look.shown[kind] ?? FIRST}
                onMore={() => setLook((now) => ({ ...now, shown: { ...now.shown, [kind]: (now.shown[kind] ?? FIRST) + NEXT } }))}
                listed={listed}
                roomId={roomId}
              />
            ))}
          </>
        )}
      </div>
      {things.length > 0 && matches > 0 && !editing && <ToResults results={results} matches={matches} />}
    </div>
  )
}

// On a phone, what can be cooked is often further down than the screen shows, and
// a tap on something at home would seem to do nothing. This says what it did, and
// leads there.
function ToResults({ results, matches }: { results: RefObject<HTMLDivElement | null>; matches: number }) {
  const t = useT()
  const typing = useKeyboardUp()
  const [below, setBelow] = useState(false)
  useEffect(() => {
    // A heading that only just shows above the bar at the foot isn't enough.
    const seen = new IntersectionObserver(([entry]) => setBelow(!entry.isIntersecting && entry.boundingClientRect.top > 0), { rootMargin: '0px 0px -160px' })
    seen.observe(results.current!)
    return () => seen.disconnect()
  }, [results])

  function go() {
    results.current?.focus({ preventScroll: true })
    results.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  if (!below || typing) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--pinned-foot)+0.75rem)] z-10 flex justify-center lg:hidden print:hidden">
      <Button type="button" onClick={go} className="pointer-events-auto rounded-full shadow-lg">{t('cook.seeMatches', { n: matches })} <ArrowDown /></Button>
    </div>
  )
}

const isPicked = (thing: HomeThing, picked: string[]) => thing.names.some((name) => picked.includes(name))

function Hint({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-card px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>
}

const KINDS: Record<Kind, { mark: string; icon: ReactNode }> = {
  ready: { mark: 'bg-primary text-primary-foreground', icon: <Check className="size-4" strokeWidth={3} /> },
  almost: { mark: 'bg-secondary', icon: <AlmostIcon className="size-4" /> },
  more: { mark: 'bg-secondary text-muted-foreground', icon: <BasketIcon className="size-4" /> },
}

function Matches({ kind, matches, shown, onMore, listed, roomId }: {
  kind: Kind
  matches: CookMatch[]
  shown: number
  onMore: () => void
  listed: Record<string, string[]>
  roomId: string | null
}) {
  const t = useT()
  const { mark, icon } = KINDS[kind]
  if (matches.length === 0) return null
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <span className={cn('inline-flex size-7 shrink-0 items-center justify-center rounded-full', mark)} aria-hidden>{icon}</span>
        <h2 className="text-xl">{t('cook.' + kind)}</h2>
        <CountBadge>{matches.length}</CountBadge>
      </div>
      <ul className="space-y-2">
        {matches.slice(0, shown).map((match) => <Match key={match.id} match={match} listed={listed[match.id]} roomId={roomId} />)}
      </ul>
      {matches.length > shown && (
        <Button type="button" variant="secondary" size="sm" className="mt-3 w-full" onClick={onMore}>{t('cook.showMore', { n: Math.min(NEXT, matches.length - shown) })}</Button>
      )}
    </section>
  )
}

// A recipe, with what it uses of what's at home and what it wants besides. It's a
// link all over, but for the button that puts the latter on the shopping list. Where
// the letters are big and the screen isn't, it's without its photo.
function Match({ match, listed = [], roomId }: { match: CookMatch; listed?: string[]; roomId: string | null }) {
  const t = useT()
  const [pending, start] = useRequest()
  const names = (needs: { name: string }[]) => needs.map((need) => need.name).join(t('common.comma'))
  const { uses, missing, also } = match
  const wanted = missing.map(keyOf).filter((food) => !listed.includes(food))
  const onList = wanted.length === 0

  function putOnList() {
    start(async () => {
      const answer = await attempt(() => addMissingAction(match.id, wanted), t('detail.addToListFailed'), t('shop.addUnsure'))
      if (!answer) return
      if (answer.added) toast.success(t('detail.addedToList'))
      else toast.info(t('cook.onListAlready'))
      keepForOffline(listPath(roomId))
    })
  }

  return (
    <li className="group @container relative rounded-xl bg-card has-[a:active]:opacity-70">
      <div className="flex gap-3 p-3">
        <RecipeThumb recipe={{ image_path: match.image_path ?? null, kind: match.kind ?? 'other' }} sizes="80px" art="size-9" className="size-20 shrink-0 rounded-lg @max-[16rem]:hidden" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <Link href={`/recipes/${match.id}`} className="min-w-0 text-base/snug font-semibold wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">{match.title}</Link>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </div>
          {uses.length > 0 && <p className="line-clamp-2 text-[0.8125rem] wrap-anywhere text-muted-foreground">{t('cook.uses', { names: names(uses) })}</p>}
          {missing.length > 3 && <p className="line-clamp-3 text-[0.8125rem] wrap-anywhere">{t('cook.missing', { n: missing.length, names: names(missing) })}</p>}
          {missing.length > 0 && missing.length <= 3 && (
            <p className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
              <span className="text-muted-foreground">{t('cook.stillNeed')}</span>
              {missing.map((need) => <span key={need.name} className="max-w-full rounded-2xl bg-secondary px-2 py-0.5 font-medium wrap-anywhere">{need.name}</span>)}
            </p>
          )}
          {also.length > 0 && <p className="line-clamp-2 text-[0.8125rem] wrap-anywhere text-muted-foreground">{t('cook.seasonings', { names: also.join(t('common.comma')) })}</p>}
          {missing.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending || onList}
              onClick={putOnList}
              aria-label={onList ? undefined : t('cook.toListAria', { recipe: match.title })}
              // Tapped again when there's nothing more to add, it isn't the link beneath.
              className="relative mt-1 h-auto min-h-10 max-w-full py-1 whitespace-normal after:absolute after:-inset-0.75 disabled:pointer-events-auto mouse:h-auto mouse:min-h-7 mouse:py-0.5"
            >
              {onList ? <Check /> : <CartIcon />} {t(pending ? 'detail.addingToList' : onList ? 'cook.onList' : 'cook.toList')}
            </Button>
          )}
        </div>
      </div>
    </li>
  )
}

// Says what there is at home: typed, with how much or several at once, or with a
// tap on one of the foods the recipes take. A few of these show to start with,
// and those that go with what's typed as it's typed.
function AddToHome({ ideas, isThere, isOfUse, offer, searchOnly, onAdd }: {
  ideas: Idea[]
  isThere: (idea: Idea) => boolean
  // Whether more could be cooked with it than with what's there.
  isOfUse: (idea: Idea) => boolean
  offer: number
  searchOnly: boolean
  onAdd: (typed: string, failed: () => void) => void
}) {
  const t = useT()
  const field = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  // The name that's looked for among them. With an input method, Chinese is in
  // Latin letters till it's written out: what's offered stays as it is meanwhile,
  // unless they're a food's (on Android, English is typed that way too).
  const [sought, setSought] = useState('')
  // Those that show to start with stay where they are once tapped, marked as
  // there: were the next to move up, a tap meant for one would add another.
  const others = (than: Idea[]) => ideas.filter((idea) => isOfUse(idea) && !than.some(({ food }) => food === idea.food))
  const [most] = useState(offer)
  const [offered, setOffered] = useState(() => others([]).slice(0, offer))
  const [seen, setSeen] = useState<Idea[]>([])
  if (offered.length === 0 && others([]).length > 0 && offer > 0) setOffered(others([]).slice(0, offer))
  const taken = useRef(-TWICE_MS)

  function showOthers() {
    const now = [...seen, ...offered], next = others(now)
    setSeen(next.length > 0 ? now : [])
    setOffered((next.length > 0 ? next : others([])).slice(0, Math.max(most, offer)))
  }

  function type(text: string, writtenOut: boolean) {
    setTyped(text)
    const name = lastName(text)
    if (writtenOut || thatGoWith(name, ideas).length > 0) setSought(name)
  }

  function add(text: string) {
    if (typedThings(text).length === 0) return
    type('', true)
    // Put back if it couldn't be saved, unless the next is being typed already.
    onAdd(text, () => setTyped((now) => now || text))
  }

  // Several lines would run into one another: the field has only one.
  function paste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text').trim()
    if (!text.includes('\n')) return
    e.preventDefault()
    const { selectionStart, selectionEnd } = e.currentTarget
    const list = text.split(/\s*\n\s*/).join(t('common.comma'))
    type((typed.slice(0, selectionStart ?? typed.length) + list + typed.slice(selectionEnd ?? typed.length)).slice(0, MAX_TYPED), true)
  }

  // In place of the name being typed, with what's typed besides it.
  function take(idea: Idea, at: number) {
    if (at - taken.current < TWICE_MS) return
    // The ones to start with take the place of those that went with the name.
    if (sought) taken.current = at
    field.current?.blur() // on a phone, the keyboard goes with it
    const name = lastName(typed), start = name ? typed.lastIndexOf(name) : -1
    add(start < 0 ? idea.name : typed.slice(0, start) + idea.name + typed.slice(start + name.length))
  }

  const showing = sought ? thatGoWith(sought, others([])).slice(0, 8) : searchOnly ? [] : offered
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          ref={field}
          value={typed}
          onChange={(e) => type(e.target.value, !(e.nativeEvent as InputEvent).isComposing)}
          onCompositionEnd={(e) => type(e.currentTarget.value, true)}
          onPaste={paste}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isComposing(e)) {
              e.preventDefault()
              add(typed)
            }
          }}
          placeholder={t('cook.addPlaceholder')}
          aria-label={t('cook.addAria')}
          maxLength={MAX_TYPED}
          enterKeyHint="done"
          className="min-w-0 flex-1"
        />
        <Button type="button" onClick={() => add(typed)} className="shrink-0"><Plus className="size-4" /> {t('common.add')}</Button>
      </div>
      {showing.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {showing.map((idea) => {
            const there = isThere(idea)
            return (
              <button
                key={idea.food}
                type="button"
                disabled={there}
                // Else the field is left at the press, that ends the input method's
                // letters, and this one is gone before the click.
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => take(idea, e.timeStamp)}
                className={cn(
                  PILL, 'inline-flex items-center gap-1',
                  there ? 'bg-secondary text-muted-foreground' : 'bg-transparent ring ring-border ring-inset hover:bg-secondary',
                )}
              >
                {there ? <Check className="size-3.5 shrink-0" /> : <Plus className="size-3.5 shrink-0" />} {idea.name}
              </button>
            )
          })}
          {showing === offered && others([...seen, ...offered]).length + seen.length > 0 && (
            <button type="button" onClick={showOthers} className="min-h-11 px-2 text-[0.9375rem] text-muted-foreground underline underline-offset-2 hover:text-foreground mouse:min-h-9 mouse:text-sm">{t('cook.otherIdeas')}</button>
          )}
        </div>
      )}
    </div>
  )
}

// What's typed last, without how much there is of it.
const lastName = (typed: string) => typedThings(typed).at(-1)?.name ?? ''

// The foods whose names have what's typed in them, those that start with it first.
// In Latin script only words that do: "ice" isn't looking for rice.
function thatGoWith(typed: string, ideas: Idea[]): Idea[] {
  const text = typed.toLowerCase(), latin = /^\p{Script=Latin}/u.test(text)
  const found = ideas.filter(({ name }) => {
    const its = name.toLowerCase()
    return latin ? ` ${its}`.includes(` ${text}`) : its.includes(text)
  })
  const starts = ({ name }: Idea) => (name.toLowerCase().startsWith(text) ? 0 : 1)
  return found.sort((a, b) => starts(a) - starts(b))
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
      className="w-28"
    />
  )
}
