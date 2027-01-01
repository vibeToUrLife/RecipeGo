'use client'
import { startTransition, useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { unstable_rethrow } from 'next/navigation'
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import { toast } from 'sonner'
import { saveRecipe, saveRecipeImageAction, type SaveRecipeState } from '@/app/recipes/actions'
import type { RecipeWithChildren, Room } from '@/lib/db-types'
import type { ImportedRecipe } from '@/lib/recipe/types'
import {
  blankValues, forgetUnsaved, importedValues, keepUnsaved, recipeValues, typedValues, unsaved, wouldLose,
  type RecipeFormValues,
} from '@/lib/recipe/form-values'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ImageUpload } from '@/components/image-upload'
import { ImportBar } from '@/components/import-bar'
import { UNIT_GROUPS } from '@/lib/unit-options'
import { MAX_MINUTES, MAX_QUANTITY, MAX_SERVINGS } from '@/lib/recipe/limits'
import { CATEGORIES, type Category } from '@/lib/recipe/category'
import { isComposing } from '@/lib/ime'
import { useT } from '@/components/i18n-provider'

type FormState = (NonNullable<SaveRecipeState> & { times: number }) | null

// The form for a new recipe, with the box to import one over it, for one
// imported already, or for changing one. Filling it anew (from an import, or
// with what was typed before the page had to be loaded again) starts its fields
// over with other values.
export function RecipeForm({ recipe, imported, shared, rooms, defaultRoomId }: {
  recipe?: RecipeWithChildren
  imported?: ImportedRecipe | null
  // The id of the recipe that's a copy of, when it's one someone else shared.
  shared?: string
  rooms: Room[]
  defaultRoomId?: string | null
}) {
  const t = useT()
  const id = recipe?.id ?? shared ?? null
  const form = useRef<HTMLFormElement>(null)
  const blank = blankValues(defaultRoomId)
  const fresh = () => (recipe ? recipeValues(recipe) : imported ? importedValues(imported, blank) : blank)
  // `from`: the import it was filled from last.
  const [filled, setFilled] = useState(() => ({ times: 0, values: fresh(), restored: false, from: null as ImportedRecipe | null }))
  // An import that would take the place of something typed, till that's agreed to.
  const [arrived, setArrived] = useState<ImportedRecipe | null>(null)
  // What came of the last save, and which filling of the form that was: an
  // error about a recipe since replaced by an import has nothing more to say.
  const [state, formAction, isPending] = useActionState(save, null)
  const error = state?.times === filled.times ? state.error : undefined
  // Photos on their way up. Saved now, the recipe would be without them.
  const [uploading, setUploading] = useState(0)
  const onBusy = (busy: boolean) => setUploading((n) => n + (busy ? 1 : -1))

  const fill = (values: RecipeFormValues, from: ImportedRecipe | null = null) => setFilled((now) => ({ times: now.times + 1, values, restored: false, from }))

  // The tab's storage can only be read once the page is up.
  useEffect(() => {
    const kept = unsaved(id)
    if (kept) startTransition(() => setFilled((now) => ({ times: now.times + 1, values: kept, restored: true, from: null })))
  }, [id])

  function fillFrom(imported: ImportedRecipe) {
    const typed = typedValues(new FormData(form.current!))
    const values = importedValues(imported, typed)
    // The text of a page that couldn't be read: its link is in the form already.
    if (imported.pasted && !imported.sourceUrl && filled.from?.needsManualEntry) values.source = typed.source
    fill(values, imported)
    if (imported.needsManualEntry) toast.info(t(imported.problem ? `form.problem.${imported.problem}` : 'form.importManual'))
    else toast.success(t('form.importedOk'))
  }

  // Enter in a box of one line goes on to the next box. It saved the recipe, with
  // nothing but its name, say, if that was all there was yet.
  function nextBox(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key !== 'Enter' || e.defaultPrevented || isComposing(e) || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    const boxes = [...e.currentTarget.querySelectorAll<HTMLElement>('input, select, textarea')]
    boxes[boxes.indexOf(e.target) + 1]?.focus()
  }

  function onImported(imported: ImportedRecipe) {
    const typed = typedValues(new FormData(form.current!))
    const before = filled.restored ? blankValues(null) : filled.values
    if (!imported.needsManualEntry && wouldLose(typed, before)) setArrived(imported)
    else fillFrom(imported)
  }

  // An answer that it couldn't be saved leaves the form as it is. No answer at
  // all may well end in the page being loaded again (a new version of the app,
  // signing in again), so till there is one, the text is kept.
  async function save(before: FormState, data: FormData): Promise<FormState> {
    const { times } = filled
    keepUnsaved(id, typedValues(data))
    try {
      const answer = await saveRecipe(before, data)
      forgetUnsaved(id)
      return { ...answer, times }
    } catch (e) {
      try {
        // On to the recipe's page: it's saved.
        unstable_rethrow(e)
      } catch (redirect) {
        forgetUnsaved(id)
        throw redirect
      }
      console.error(e)
      return { ...before, error: t('form.saveFailed'), times }
    }
  }

  return (
    <>
      {imported && <p role="status" className="mb-5 rounded-md bg-muted px-3 py-2 text-sm">{t('form.importedOk')}</p>}
      {!recipe && !imported && (
        <>
          <ImportBar onImported={onImported} />
          <div className="mb-5 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {t('form.orManual')}
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      {filled.restored && (
        <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 basis-60">{t('form.restored')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => { forgetUnsaved(id); fill(fresh()) }}>
            {recipe ? t('form.discardChanges') : t('form.startOver')}
          </Button>
        </div>
      )}
      {filled.from?.pasted && <p role="status" className="mb-5 rounded-md bg-muted px-3 py-2 text-sm">{t('form.importedPasted')}</p>}
      {filled.from?.fromText && (
        <p role="status" className="mb-5 rounded-md bg-muted px-3 py-2 text-sm">
          {t('form.importedText')}{' '}
          <a href={filled.values.source} target="_blank" rel="noreferrer" className="font-medium text-primary underline">{t('form.openPage')}</a>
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
        className="space-y-5"
      >
        {recipe && !state?.gone && <input type="hidden" name="id" value={recipe.id} />}
        <input type="hidden" name="seen" value={state?.seen ?? filled.values.seen} />
        {/* On a recipe that exists, a new photo is saved to it the moment it's
            uploaded, so leaving without Save keeps it. A new recipe has nothing
            to save it to yet, and step photos follow steps that may have moved
            since the last save, so those go with the form. An import leaves the
            photo alone, also one that's still uploading. */}
        <input type="hidden" name="image_path_was" value={filled.values.photoWas} />
        <ImageUpload
          key={filled.restored ? 'restored' : 'fresh'}
          name="image_path"
          defaultPath={filled.values.photo}
          onUploaded={recipe ? async (path) => (await saveRecipeImageAction(recipe.id, path)).ok : undefined}
          onBusy={onBusy}
        />
        <RecipeFields key={filled.times} values={filled.values} rooms={rooms} told={recipe?.category ? null : recipe?.kind} onBusy={onBusy} />

        {error && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}
        <Button type="submit" className="w-full" disabled={isPending || uploading > 0}>
          {uploading > 0 ? t('form.photoUploading') : isPending ? t('form.saving') : recipe && !state?.gone ? t('form.saveChanges') : t('form.create')}
        </Button>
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
    </>
  )
}

type Row = { id: string; name: string; qty: string; unit: string }
type StepRow = { id: string; text: string; image: string }

// Everything but the recipe's own photo. told: the kind it's told to be, if
// nobody has picked one.
function RecipeFields({ values, rooms, told, onBusy }: {
  values: RecipeFormValues
  rooms: Room[]
  told?: Category | null
  onBusy: (busy: boolean) => void
}) {
  const t = useT()
  const [ings, setIngs] = useState<Row[]>(() => values.ingredients.map((ing, i) => ({ id: `ing-${i}`, ...ing })))
  const [steps, setSteps] = useState<StepRow[]>(() => values.steps.map((s, i) => ({ id: `step-${i}`, text: s.text, image: s.photo })))
  const nextIngId = useRef(values.ingredients.length)
  const nextStepId = useRef(values.steps.length)

  // Drag-and-drop step reordering (wrote a step in the wrong place → drag it,
  // no delete-and-retype). Native HTML5 DnD; a row only becomes draggable while
  // its grip is pressed (armed) so dragging never hijacks text selection in the
  // textareas. Rows are keyed, so reordering state moves the real DOM nodes —
  // typed (uncontrolled) text travels with them and the form submits in the new
  // order; step numbers are reassigned on save.
  const [armedStepId, setArmedStepId] = useState<string | null>(null)
  const [dragStepId, setDragStepId] = useState<string | null>(null)

  // Enter in an ingredient row means "next ingredient", not "save the recipe" —
  // implicit form submission would otherwise fire the moment you finish typing
  // one. A row reads quantity, unit, name, and is typed in that order: from the
  // qty box Enter moves along to the name (the unit is picked from a list, not
  // typed); from the name it goes on to the next row's qty box, adding a row
  // when you're already at the end.
  const ingQtyRefs = useRef(new Map<string, HTMLInputElement>())
  const ingNameRefs = useRef(new Map<string, HTMLInputElement>())
  const stepRefs = useRef(new Map<string, HTMLTextAreaElement>())

  // A row that's added gets the cursor as well. A phone brings up its keyboard for
  // that only within the tap or keystroke itself, and the row isn't in the DOM
  // until React has rendered it: so that's made to happen there and then.
  function addIngredient() {
    const id = `ing-${nextIngId.current++}`
    flushSync(() => setIngs([...ings, { id, name: '', qty: '', unit: '' }]))
    return id
  }

  function addStep() {
    const id = `step-${nextStepId.current++}`
    flushSync(() => setSteps([...steps, { id, text: '', image: '' }]))
    return id
  }

  function focusIngName(id: string) {
    ingNameRefs.current.get(id)?.focus()
  }

  function focusIngQty(id: string) {
    ingQtyRefs.current.get(id)?.focus()
  }

  function ingredientKeyDown(e: KeyboardEvent<HTMLInputElement>, index: number, fromQty: boolean) {
    if (e.key !== 'Enter' || isComposing(e)) return
    e.preventDefault()
    if (fromQty) { focusIngName(ings[index].id); return }
    const next = ings[index + 1]
    if (next) { focusIngQty(next.id); return }
    // Last row: only grow the list once there's something in it, so holding
    // Enter can't stack up blank rows.
    if (!e.currentTarget.value.trim()) return
    focusIngQty(addIngredient())
  }

  function moveStep(fromId: string, toId: string) {
    if (fromId === toId) return
    setSteps((prev) => {
      const from = prev.findIndex((r) => r.id === fromId)
      const to = prev.findIndex((r) => r.id === toId)
      if (from < 0 || to < 0 || from === to) return prev
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  return (
    <>
      <input type="hidden" name="source_url" value={values.source} />

      <div className="space-y-2">
        <Label htmlFor="title">{t('form.title')}</Label>
        <Input id="title" name="title" required defaultValue={values.title} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">{t('form.description')}</Label>
        <Textarea id="description" name="description" defaultValue={values.description} />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-2"><Label htmlFor="servings">{t('form.servings')}</Label><Input id="servings" name="servings" type="number" min={1} max={MAX_SERVINGS} step={1} placeholder="1" defaultValue={values.servings} /></div>
        <div className="space-y-2"><Label htmlFor="prep_minutes">{t('form.prep')}</Label><Input id="prep_minutes" name="prep_minutes" type="number" min={0} max={MAX_MINUTES} defaultValue={values.prep} /></div>
        <div className="space-y-2"><Label htmlFor="cook_minutes">{t('form.cook')}</Label><Input id="cook_minutes" name="cook_minutes" type="number" min={0} max={MAX_MINUTES} defaultValue={values.cook} /></div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="room_id">{t('form.collection')}</Label>
        <select id="room_id" name="room_id" defaultValue={values.room}
          className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
          <option value="">{t('form.collectionPersonal')}</option>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="category">{t('form.category')}</Label>
          <select id="category" name="category" defaultValue={values.category}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
            <option value="">{told ? t('form.categoryTold', { kind: t('kind.' + told) }) : t('form.categoryAuto')}</option>
            {CATEGORIES.map((kind) => <option key={kind} value={kind}>{t('kind.' + kind)}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="difficulty">{t('form.difficulty')}</Label>
          <select id="difficulty" name="difficulty" defaultValue={values.difficulty}
            className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm">
            <option value="">{t('form.diffNone')}</option>
            <option value="easy">{t('form.diffEasy')}</option>
            <option value="medium">{t('form.diffMedium')}</option>
            <option value="hard">{t('form.diffHard')}</option>
          </select>
        </div>
      </div>

      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-semibold">{t('form.ingredients')}</legend>
        {ings.map((row, i) => (
          <div key={row.id} className="flex gap-2">
            <Input
              name="ing_qty"
              type="number"
              min={0}
              max={MAX_QUANTITY}
              step="any"
              inputMode="decimal"
              placeholder={t('form.qty')}
              defaultValue={row.qty}
              onKeyDown={(e) => ingredientKeyDown(e, i, true)}
              ref={(el: HTMLInputElement | null) => {
                if (el) ingQtyRefs.current.set(row.id, el)
                else ingQtyRefs.current.delete(row.id)
              }}
              className="w-16 sm:w-24"
            />
            <select name="ing_unit" defaultValue={row.unit} aria-label={t('form.unit')} className="h-8 w-20 shrink-0 rounded-lg border border-input bg-background px-2 text-sm">
              <option value="">{t('form.unit')}</option>
              {UNIT_GROUPS.map((g) => (
                <optgroup key={g.label} label={t('unitGroup.' + g.label)}>
                  {g.units.map((u) => <option key={u} value={u}>{t('unit.' + u)}</option>)}
                </optgroup>
              ))}
            </select>
            <Input
              name="ing_name"
              placeholder={t('form.ingredientName')}
              defaultValue={row.name}
              onKeyDown={(e) => ingredientKeyDown(e, i, false)}
              ref={(el: HTMLInputElement | null) => {
                if (el) ingNameRefs.current.set(row.id, el)
                else ingNameRefs.current.delete(row.id)
              }}
              className="flex-1"
            />
            <Button type="button" variant="ghost" size="icon" aria-label={t('form.removeIngredient')} onClick={() => setIngs(ings.filter((r) => r.id !== row.id))}>✕</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => focusIngName(addIngredient())}>{t('form.addIngredient')}</Button>
      </fieldset>

      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-semibold">{t('form.method')}</legend>
        {steps.map((row, i) => (
          <div
            key={row.id}
            draggable={armedStepId === row.id}
            onDragStart={(e) => {
              setDragStepId(row.id)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', '') // Firefox needs data to start a drag
            }}
            onDragEnter={() => { if (dragStepId) moveStep(dragStepId, row.id) }}
            onDragOver={(e) => { if (dragStepId) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' } }}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={() => { setDragStepId(null); setArmedStepId(null) }}
            className={`flex gap-2 rounded-md ${dragStepId === row.id ? 'opacity-50 ring-2 ring-primary/40' : ''}`}
          >
            <button
              type="button"
              aria-label={t('form.dragToReorder')}
              title={t('form.dragToReorder')}
              onPointerDown={() => setArmedStepId(row.id)}
              onPointerUp={() => setArmedStepId(null)}
              onPointerCancel={() => setArmedStepId(null)}
              className="relative hidden cursor-grab touch-none pt-2.5 text-muted-foreground after:absolute after:inset-y-0 after:-right-2 after:-left-3 hover:text-foreground active:cursor-grabbing sm:block"
            >
              <GripVertical className="size-4" />
            </button>
            {/* Touch drag is unreliable on phones, so small screens swap the grip for up/down arrows. */}
            <div className="flex flex-col sm:hidden">
              <button
                type="button"
                aria-label={t('form.moveStepUp')}
                disabled={i === 0}
                onClick={() => { if (i > 0) moveStep(row.id, steps[i - 1].id) }}
                className="relative px-0.5 py-1.5 text-muted-foreground after:absolute after:inset-y-0 after:-right-2 after:-left-3 hover:text-foreground disabled:opacity-30"
              >
                <ChevronUp className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('form.moveStepDown')}
                disabled={i === steps.length - 1}
                onClick={() => { if (i < steps.length - 1) moveStep(row.id, steps[i + 1].id) }}
                className="relative px-0.5 py-1.5 text-muted-foreground after:absolute after:inset-y-0 after:-right-2 after:-left-3 hover:text-foreground disabled:opacity-30"
              >
                <ChevronDown className="size-4" />
              </button>
            </div>
            <span className="pt-2 text-sm text-muted-foreground">{i + 1}.</span>
            <div className="min-w-0 flex-1 space-y-2">
              <Textarea
                name="step_text"
                placeholder={t('form.describeStep')}
                defaultValue={row.text}
                ref={(el: HTMLTextAreaElement | null) => {
                  if (el) stepRefs.current.set(row.id, el)
                  else stepRefs.current.delete(row.id)
                }}
              />
              <ImageUpload name="step_image" defaultPath={row.image} compact onBusy={onBusy} />
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={t('form.removeStep')} onClick={() => setSteps(steps.filter((r) => r.id !== row.id))}>✕</Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => stepRefs.current.get(addStep())?.focus()}>{t('form.addStep')}</Button>
      </fieldset>
    </>
  )
}
