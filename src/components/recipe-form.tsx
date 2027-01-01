'use client'
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { unstable_rethrow } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { saveRecipe, saveRecipeImageAction, type SaveRecipeState } from '@/app/recipes/actions'
import type { RecipeWithChildren, Room } from '@/lib/db-types'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { blankValues, importedValues, isNew, recipeValues, sameValues, typedOver, typedValues, wouldLose, type RecipeFormValues } from '@/lib/recipe/form-values'
import { drafts, forgetDraft, type Draft } from '@/lib/recipe/drafts'
import { useDraft } from '@/lib/recipe/use-draft'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ImageUpload } from '@/components/image-upload'
import { ImportBar } from '@/components/import-bar'
import { IngredientRows } from '@/components/ingredient-rows'
import { StepRows } from '@/components/step-rows'
import { MAX_MINUTES, MAX_SERVINGS } from '@/lib/recipe/limits'
import { CATEGORIES, type Category } from '@/lib/recipe/category'
import { DIFFICULTY } from '@/lib/i18n'
import { isComposing } from '@/lib/ime'
import { useKeyboardUp } from '@/lib/use-keyboard-up'
import { cn } from '@/lib/utils'
import { useT } from '@/components/i18n-provider'

type FormState = (NonNullable<SaveRecipeState> & { times: number }) | null

// What the form is filled with. Filling it anew (from an import, or with what was
// typed before) starts its boxes over with other values.
interface Filled {
  times: number
  values: RecipeFormValues
  // What it was opened with: typed back to that, there's nothing to keep.
  start: RecipeFormValues
  // It's what was typed before. `old`: some of it still is, its photo, say.
  restored: boolean
  old: boolean
  // The import it was filled from last. It leaves the photo alone, also one
  // that's still on its way up; `photos` is how often that was filled anew.
  from: ImportedRecipe | null
  photos: number
}

const noSubscribe = () => () => {}

// The form for a new recipe, with a line to import one from, for one imported
// already, or for changing one. Its name, what goes in and how it's made are all
// there is to see at first; what's seldom filled in is folded away (More).
export function RecipeForm({ owner, recipe, imported, shared, rooms, defaultRoomId, children }: {
  // Whose drafts to keep and look for.
  owner: string
  recipe?: RecipeWithChildren
  imported?: ImportedRecipe | null
  // The id of the recipe that's a copy of, when it's one someone else shared.
  shared?: string
  rooms: Room[]
  defaultRoomId?: string | null
  // What else there is to do on the page, before Save, which ends it.
  children?: ReactNode
}) {
  const t = useT()
  const id = recipe?.id ?? shared ?? null
  const form = useRef<HTMLFormElement>(null)
  const [filled, setFilled] = useState<Filled>(() => {
    const blank = blankValues(rooms.find((room) => room.id === defaultRoomId)?.id)
    const start = recipe ? recipeValues(recipe) : imported ? importedValues(imported, blank) : blank
    return { times: 0, values: start, start, restored: false, old: false, from: null, photos: 0 }
  })
  const { kept, keep, keepSoon, goOnWith, drop } = useDraft(owner, id, form, filled.start)
  // Typed before, and only put back if they say so: before someone else changed
  // the recipe, or with something typed here already. The newest comes first.
  const [waiting, setWaiting] = useState<Draft[]>([])
  const older = filled.restored ? undefined : waiting[0]
  const [opening, setOpening] = useState(false)
  const [dropping, setDropping] = useState(false)
  // An import that would take the place of something typed, till that's agreed to.
  const [arrived, setArrived] = useState<ImportedRecipe | null>(null)
  // What came of the last save, and which filling of the form that was: an
  // error about a recipe since replaced by an import has nothing more to say.
  const [state, formAction, isPending] = useActionState(save, null)
  const answer = state?.times === filled.times ? state : null
  const [more, setMore] = useState(false)
  // Photos on their way up, of its steps or its own. Saved now, the recipe would
  // be without them.
  const [uploading, setUploading] = useState(0)
  const stepPhotos = useRef(0)
  function onBusy(busy: boolean) {
    setUploading((n) => n + (busy ? 1 : -1))
    if (!busy) keepSoon()
  }
  function onStepBusy(busy: boolean) {
    stepPhotos.current += busy ? 1 : -1
    onBusy(busy)
  }
  // Before the page has come to life, Save would send what's typed without what
  // it comes to: not one ingredient.
  const alive = useSyncExternalStore(noSubscribe, () => true, () => false)

  function open(draft: Draft) {
    goOnWith(draft)
    setFilled((now) => ({ ...now, times: now.times + 1, photos: now.photos + 1, values: draft.values, restored: true, old: true, from: null }))
  }

  // What the phone kept can only be read once the page is up, and what's in the
  // boxes by then, a moment after that.
  const putBack = useRef(() => {
    const here = typedValues(new FormData(form.current!)), { start } = filled
    const before = drafts(owner, id).map((draft) => ({ ...draft, values: typedOver(start, draft.values) }))
    const left = before.filter(({ values }) => !sameValues(values, start))
    // Saved after all, without the answer having got here.
    for (const draft of before) if (!left.includes(draft)) forgetDraft(draft)
    const latest = left.find(({ values }) => !recipe || values.seen === recipe.updated_at)
    const typed = isNew(here, latest ? [start, latest.values] : [start])
    startTransition(() => {
      if (latest && !typed) open(latest)
      // Another new recipe is there the next time.
      if (recipe || typed) setWaiting(typed ? left : left.filter((draft) => draft !== latest))
    })
    if (typed) keepSoon()
  })
  useEffect(() => {
    const soon = setTimeout(() => putBack.current())
    return () => clearTimeout(soon)
  }, [])

  // A box that won't do, in what's folded away: unfolded, for the browser to
  // point at it. Nothing would seem to come of Save otherwise.
  useEffect(() => {
    const el = form.current!
    const unfold = (e: Event) => { if ((e.target as Element).closest('[data-more]')) flushSync(() => setMore(true)) }
    el.addEventListener('invalid', unfold, true)
    return () => el.removeEventListener('invalid', unfold, true)
  }, [])

  function openOlder() {
    if (!older) return
    drop(false)
    setWaiting(waiting.slice(1))
    open(older)
  }

  // What they'd typed before isn't wanted.
  function startOver() {
    if (older) {
      forgetDraft(older)
      setWaiting(waiting.slice(1))
      return
    }
    drop(false)
    // Someone may have changed the recipe since this was opened.
    const start = recipe && recipe.updated_at !== filled.start.seen ? recipeValues(recipe) : filled.start
    setFilled((now) => ({ ...now, times: now.times + 1, photos: now.photos + 1, values: start, start, restored: false, old: false, from: null }))
  }

  function fillFrom(imported: ImportedRecipe) {
    const typed = typedValues(new FormData(form.current!))
    if (imported.needsManualEntry) {
      // There's only its link and its title, and what's in the boxes stays there.
      const title = typed.title.trim() ? null : imported.name
      if (title) form.current!.querySelector<HTMLInputElement>('#title')!.value = title
      setFilled((now) => ({ ...now, values: { ...now.values, title: title ?? now.values.title, source: imported.sourceUrl }, from: imported }))
      toast.info(t(imported.problem ? `form.problem.${imported.problem}` : 'form.importManual'))
    } else {
      const values = importedValues(imported, typed)
      // The text of a page that couldn't be read: its link is in the form already.
      if (imported.pasted && !imported.sourceUrl && filled.from?.needsManualEntry) values.source = typed.source
      setFilled((now) => ({ ...now, times: now.times + 1, values, restored: false, from: imported }))
      toast.success(t('form.importedOk'))
    }
    keepSoon()
  }

  // Enter in a box of one line goes on to the next box. It saved the recipe, with
  // nothing but its name, say, if that was all there was yet.
  function nextBox(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key !== 'Enter' || e.defaultPrevented || isComposing(e) || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    const boxes = [...e.currentTarget.querySelectorAll<HTMLElement>('input:not([type=hidden], [type=file]), select, textarea')]
      .filter((box) => box === e.target || !box.closest('[hidden], [data-aside]'))
    boxes[boxes.indexOf(e.target) + 1]?.focus()
  }

  function onImported(imported: ImportedRecipe) {
    const typed = typedValues(new FormData(form.current!))
    const before = filled.restored ? blankValues(null) : filled.values
    if (!imported.needsManualEntry && (wouldLose(typed, before) || stepPhotos.current)) setArrived(imported)
    else fillFrom(imported)
  }

  // An answer that it couldn't be saved leaves the form as it is, and its draft
  // too, till it's saved. No answer at all may well end in the page being loaded
  // again (a new version of the app, signing in again).
  async function save(before: FormState, data: FormData): Promise<FormState> {
    const { times } = filled
    keep()
    // Told that someone else had changed it, that was of what's been replaced since.
    const told = before && before.times !== times ? { ...before, seen: undefined } : before
    try {
      return { ...(await saveRecipe(told, data)), times }
    } catch (e) {
      try {
        // On to the recipe's page: it's saved.
        unstable_rethrow(e)
      } catch (redirect) {
        drop(true)
        throw redirect
      }
      console.error(e)
      return { ...told, error: t('form.saveFailed'), times }
    }
  }
  // What's wrong may be in what's folded away.
  const [seenFold, setSeenFold] = useState<FormState>(null)
  if (state !== seenFold) {
    setSeenFold(state)
    if (state?.folded) setMore(true)
  }

  const note = 'mb-4 rounded-xl bg-card px-3.5 py-2.5 text-sm'
  const notice = !older ? (recipe ? 'form.restoredChanges' : 'form.restored') : recipe && older.values.seen !== recipe.updated_at ? 'form.olderDraft' : 'form.anotherDraft'
  const discard = older || recipe ? 'form.discardChanges' : 'form.startOver'
  return (
    <>
      {imported && !filled.restored && <p role="status" className={note}>{t('form.importedOk')}</p>}
      {(filled.restored || older) && (
        <div role="status" className={cn(note, 'flex flex-wrap items-center justify-end gap-2')}>
          <span className="min-w-0 flex-1 basis-52">{t(notice)}</span>
          {older && (
            <Button variant="secondary" size="sm" onClick={() => (sameValues(typedValues(new FormData(form.current!)), filled.start) ? openOlder() : setOpening(true))}>
              {t('form.openDraft')}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setDropping(true)}>{t(discard)}</Button>
        </div>
      )}
      {filled.from?.pasted && <p role="status" className={note}>{t('form.importedPasted')}</p>}
      {filled.from?.fromText && (
        <p role="status" className={note}>
          {t('form.importedText')}{' '}
          <a href={filled.values.source} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">{t('form.openPage')}</a>
        </p>
      )}
      <form
        ref={form}
        action={formAction}
        // React empties a form once its action is done, whatever came of it. Sent
        // from here it leaves the form alone, so a save that's refused (a name
        // that's taken, say) doesn't take everything typed with it.
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          startTransition(() => formAction(data))
        }}
        onKeyDown={nextBox}
        className="flex flex-1 flex-col gap-5"
      >
        {recipe && !state?.gone && <input type="hidden" name="id" value={recipe.id} />}
        <input type="hidden" name="seen" value={filled.values.seen} />
        {/* Told of someone else's changes, Save goes over them. That isn't kept
            with the rest: left, and gone back to, it's to be told of again. */}
        {answer?.seen && <input type="hidden" name="over" value={answer.seen} />}
        {/* Photos put in some time ago may have been cleared out meanwhile (ImageUpload
            says so too, of one that has). */}
        {filled.old && <input type="hidden" name="check_photos" value="1" />}
        <div className="flex gap-3">
          {/* On a recipe that exists, a new photo is saved to it the moment it's
              uploaded, so leaving without Save keeps it. A new recipe has nothing
              to save it to yet, and step photos follow steps that may have moved
              since the last save, so those go with the form. */}
          <input type="hidden" name="image_path_was" value={filled.values.photoWas} />
          <ImageUpload
            key={`photo ${filled.photos}`}
            defaultPath={filled.values.photo}
            onUploaded={recipe ? async (path) => {
              const { ok } = await saveRecipeImageAction(recipe.id, path)
              // Saved already, it's nothing to keep a draft for, nor to send again:
              // someone else may give it another before this is saved.
              if (ok) setFilled((now) => ({ ...now, start: { ...now.start, photo: path, photoWas: path }, values: { ...now.values, photoWas: path } }))
              return ok
            } : undefined}
            onBusy={onBusy}
          />
          <div key={`title ${filled.times}`} className="min-w-0 flex-1 space-y-2 self-end">
            <Label htmlFor="title" className="text-muted-foreground">{t('form.title')}</Label>
            <Input id="title" name="title" required autoComplete="off" enterKeyHint="next" defaultValue={filled.values.title} className="bg-card" />
          </div>
        </div>
        {!recipe && !imported && <ImportBar onImported={onImported} />}
        <RecipeFields
          key={filled.times}
          values={filled.values}
          rooms={rooms}
          told={recipe?.category ? null : recipe?.kind}
          more={more}
          onMore={setMore}
          onChange={keepSoon}
          onBusy={onStepBusy}
        />
        {children}
        <SaveBar error={answer?.error} kept={kept}>
          <Button type="submit" className="h-12 min-w-47.5 px-5 font-semibold mouse:h-9 mouse:min-w-40" disabled={!alive || isPending || uploading > 0}>
            {t(uploading > 0 ? 'form.photoUploading' : isPending ? 'form.saving' : state?.gone ? 'form.create' : 'common.save')}
          </Button>
        </SaveBar>
      </form>
      <ConfirmDialog
        open={arrived !== null}
        onOpenChange={(open) => { if (!open) setArrived(null) }}
        title={t('form.replaceTitle')}
        body={t(arrived && !arrived.name ? 'form.replaceBodyUnnamed' : 'form.replaceBody', { name: arrived?.name ?? '' })}
        cancel={t('form.replaceKeep')}
        confirm={t('form.replaceConfirm')}
        onConfirm={() => fillFrom(arrived!)}
      />
      <ConfirmDialog
        open={opening}
        onOpenChange={setOpening}
        title={t('form.openTitle')}
        body={t('form.openBody')}
        cancel={t('form.replaceKeep')}
        confirm={t('form.openDraft')}
        onConfirm={openOlder}
      />
      <ConfirmDialog
        open={dropping}
        onOpenChange={setDropping}
        title={t('form.dropTitle')}
        body={t(older ? 'form.dropBodyOlder' : recipe ? 'form.dropBodyChanges' : 'form.dropBody')}
        cancel={t('form.replaceKeep')}
        confirm={t(discard)}
        onConfirm={startOver}
      />
    </>
  )
}

// Save, always in reach: the end of the form, pinned to the foot of the screen
// till they get there. Not while a phone's keyboard is up, or with the phone on
// its side, which leave no room for it. What the browser scrolls to and the
// toasts keep clear of it by --save-bar (app/globals.css), as it grows with an
// error, and with the letters.
function SaveBar({ error, kept, children }: { error?: string; kept: 'kept' | 'full' | null; children: ReactNode }) {
  const t = useT()
  const typing = useKeyboardUp()
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const root = document.documentElement
    const sized = new ResizeObserver(() => root.style.setProperty('--save-bar', `${bar.current!.offsetHeight}px`))
    sized.observe(bar.current!)
    return () => {
      sized.disconnect()
      root.style.removeProperty('--save-bar')
    }
  }, [])
  return (
    <div
      ref={bar}
      data-save-bar={typing ? 'typing' : 'pinned'}
      className={cn(
        'foot-fade pointer-events-none bottom-[calc(var(--foot)-var(--foot-most))] z-15 -mx-4 mt-auto -mb-6 space-y-2 px-4 pb-[calc(0.625rem+var(--foot-most))] *:pointer-events-auto',
        'low:static low:mx-0 low:mb-0 low:bg-none low:p-0',
        typing ? 'static' : 'sticky',
      )}
    >
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">{error}</p>}
      {/* With big letters on a small phone, on a line each. */}
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <span role="status" className={cn('grow basis-40 text-sm', kept === 'full' ? 'text-destructive' : 'text-muted-foreground')}>
          {kept && t(kept === 'full' ? 'form.draftNotKept' : 'form.draftKept')}
        </span>
        {children}
      </div>
    </div>
  )
}

// Everything but the recipe's name and its own photo. told: the kind it's told to
// be, if nobody has picked one.
function RecipeFields({ values, rooms, told, more, onMore, onChange, onBusy }: {
  values: RecipeFormValues
  rooms: Room[]
  told?: Category | null
  more: boolean
  onMore: (open: boolean) => void
  onChange: () => void
  onBusy: (busy: boolean) => void
}) {
  const t = useT()
  // The boxes hold what's typed themselves. This is told of it, to say what's in
  // those that are folded away.
  const [now, setNow] = useState(values)
  const box = (name: 'servings' | 'prep' | 'cook' | 'room' | 'category' | 'difficulty' | 'description') => ({
    defaultValue: values[name],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setNow((was) => ({ ...was, [name]: e.target.value })),
  })
  const many = useRef<HTMLInputElement>(null)
  const servings = Math.trunc(Number(now.servings)) || 1
  function serve(by: number) {
    // From what's in the box, which may have been typed in before the page came to life.
    const n = Math.min(MAX_SERVINGS, Math.max(1, (Math.trunc(Number(many.current!.value)) || 1) + by))
    many.current!.value = String(n)
    setNow((was) => ({ ...was, servings: String(n) }))
    onChange()
  }

  const minutes = (Number(now.prep) || 0) + (Number(now.cook) || 0)
  const filledIn = [
    minutes > 0 && t('detail.min', { n: minutes }),
    now.category && t('kind.' + now.category),
    now.difficulty && t(DIFFICULTY[now.difficulty as keyof typeof DIFFICULTY]),
    now.description.trim() && t('form.description'),
  ].filter(Boolean)
  const summary = [
    // Where it goes matters once there's more than one place for it.
    rooms.length > 0 && t('form.savedIn', { where: rooms.find((room) => room.id === now.room)?.name ?? t('nav.myRecipes') }),
    filledIn.length ? filledIn.join(' · ') : t('form.moreIs'),
  ].filter(Boolean).join(' · ')

  return (
    <>
      <input type="hidden" name="source_url" value={values.source} />

      <section aria-labelledby="ingredients-label" className="space-y-2">
        {/* With big letters on a narrow phone, − and ＋ are less wide, and with the
            biggest it's the number alone. */}
        <div className="@container flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="ingredients-label" className="text-lg">{t('form.ingredients')}</h2>
          <div data-aside className="flex items-center rounded-3xl bg-card">
            <Button variant="ghost" size="icon" className="text-lg @max-[12rem]:w-9" aria-label={t('detail.fewer')} disabled={servings <= 1} onClick={() => serve(-1)}>−</Button>
            <Input
              ref={many}
              name="servings"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_SERVINGS}
              step={1}
              placeholder="1"
              aria-label={t('form.servings')}
              {...box('servings')}
              style={{ '--digits': now.servings.length } as CSSProperties}
              className="w-[max(2.75rem,calc(var(--digits)*1ch+1rem))] bg-transparent [appearance:textfield] px-1 text-center font-semibold mouse:w-[max(2.5rem,calc(var(--digits)*1ch+1rem))] mouse:px-1 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="mouse:text-sm @max-[8.5rem]:sr-only">{t('form.people', { n: servings })}</span>
            <Button variant="ghost" size="icon" className="text-lg @max-[12rem]:w-9" aria-label={t('detail.more')} disabled={servings >= MAX_SERVINGS} onClick={() => serve(1)}>＋</Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{t('form.ingredientsHint')}</p>
        <IngredientRows ingredients={values.ingredients} onChange={onChange} />
      </section>

      <section aria-labelledby="method-label" className="space-y-2">
        <h2 id="method-label" className="text-lg">{t('form.method')}</h2>
        <StepRows steps={values.steps} onChange={onChange} onBusy={onBusy} />
      </section>

      <div className="rounded-xl bg-card">
        <button
          type="button"
          aria-expanded={more}
          aria-controls="more-fields"
          onClick={() => onMore(!more)}
          className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 mouse:min-h-10"
        >
          <span className="shrink-0 font-semibold mouse:text-sm">{t('form.more')}</span>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{!more && summary}</span>
          <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', more && 'rotate-180')} />
        </button>
        {/* Still there when it's folded, to be sent along. */}
        <div id="more-fields" data-more hidden={!more} className="space-y-4 border-t p-3.5">
          {rooms.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="room_id">{t('form.collection')}</Label>
              <Select id="room_id" name="room_id" {...box('room')} className="w-full">
                <option value="">{t('form.collectionPersonal')}</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="prep_minutes">{t('form.prep')}</Label><Input id="prep_minutes" name="prep_minutes" type="number" inputMode="numeric" min={0} max={MAX_MINUTES} {...box('prep')} /></div>
            <div className="space-y-2"><Label htmlFor="cook_minutes">{t('form.cook')}</Label><Input id="cook_minutes" name="cook_minutes" type="number" inputMode="numeric" min={0} max={MAX_MINUTES} {...box('cook')} /></div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="category">{t('form.category')}</Label>
              <Select id="category" name="category" {...box('category')} className="w-full">
                <option value="">{told ? t('form.categoryTold', { kind: t('kind.' + told) }) : t('form.categoryAuto')}</option>
                {CATEGORIES.map((kind) => <option key={kind} value={kind}>{t('kind.' + kind)}</option>)}
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="difficulty">{t('form.difficulty')}</Label>
              <Select id="difficulty" name="difficulty" {...box('difficulty')} className="w-full">
                <option value="">{t('form.diffNone')}</option>
                {Object.entries(DIFFICULTY).map(([level, label]) => <option key={level} value={level}>{t(label)}</option>)}
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">{t('form.description')}</Label>
            <Textarea id="description" name="description" {...box('description')} />
          </div>
        </div>
      </div>
    </>
  )
}
