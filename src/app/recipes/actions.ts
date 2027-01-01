'use server'
import { redirect, RedirectType } from 'next/navigation'
import { refresh, revalidatePath } from 'next/cache'
import { createRecipe, updateRecipe, deleteRecipe, deleteRecipes, getRecipe, getRecipeNamed, setFavourite, setRecipeImage } from '@/lib/data/recipes'
import { clearUnusedPhotos, photosIn, photosOf, withoutLostPhotos } from '@/lib/data/photos'
import { categorizeIngredient } from '@/lib/aisles'
import { VALID_UNITS } from '@/lib/unit-options'
import { MAX_INGREDIENT, MAX_MINUTES, MAX_QUANTITY, MAX_SERVINGS, MAX_TEXT, MAX_TITLE } from '@/lib/recipe/limits'
import { CATEGORIES } from '@/lib/recipe/category'
import { recipeValues, sameValues, typedValues } from '@/lib/recipe/form-values'
import { samplesIn } from '@/lib/recipe/samples'
import { getLocale, getT } from '@/lib/i18n-server'
import type { Answer } from '@/lib/attempt'
import type { RecipeFormData, RecipeWithChildren } from '@/lib/db-types'
import type { Unit } from '@/lib/types'

// A box with a number in it, as one the database takes; null when it's empty.
// The form won't send anything else, so past that it's an error of its own.
class BadNumber extends Error {}
function number(value: FormDataEntryValue | undefined | null, { min = 0, max, whole = true }: { min?: number; max: number; whole?: boolean }): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) throw new BadNumber()
  return n
}

// A text that's no longer than it can be. The form takes any, as cutting off
// the end of what was pasted would lose it without a word: this says which.
class TooLong extends Error {
  constructor(readonly text: string, readonly max: number) { super() }
}
function text(value: FormDataEntryValue | undefined | null, max: number): string {
  const clean = typeof value === 'string' ? value.trim() : ''
  if (clean.length > max) throw new TooLong(clean, max)
  return clean
}

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const

function parseForm(formData: FormData): RecipeFormData {
  const one = (name: string) => ((formData.get(name) as string | null) ?? '').trim()
  const names = formData.getAll('ing_name') as string[]
  const qtys = formData.getAll('ing_qty')
  const units = formData.getAll('ing_unit') as string[]
  const ingredients = names
    .map((name, i) => ({
      name: text(name, MAX_INGREDIENT),
      quantity: number(qtys[i], { max: MAX_QUANTITY, whole: false }),
      unit: VALID_UNITS.includes(units[i] as NonNullable<Unit>) ? (units[i] as Unit) : null,
      category: categorizeIngredient(name),
      position: i,
    }))
    .filter((ing) => ing.name.length > 0)

  // step_text and step_image are emitted once per row, so they stay index-aligned.
  // A step can be a photo and no words.
  const stepTexts = formData.getAll('step_text') as string[]
  const stepImages = formData.getAll('step_image') as string[]
  const steps = stepTexts
    .map((t, i) => ({ text: text(t, MAX_TEXT), image_path: stepImages[i] || null }))
    .filter((s) => s.text.length > 0 || s.image_path)
    .map((s, i) => ({ step_number: i + 1, text: s.text, image_path: s.image_path }))

  // On a recipe that exists, a photo nobody touched here is left as it is.
  const photo = one('image_path')
  const untouched = formData.get('id') && photo === one('image_path_was')
  return {
    title: text(formData.get('title'), MAX_TITLE),
    description: text(formData.get('description'), MAX_TEXT) || null,
    servings: number(formData.get('servings'), { min: 1, max: MAX_SERVINGS }) ?? 1,
    prep_minutes: number(formData.get('prep_minutes'), { max: MAX_MINUTES }),
    cook_minutes: number(formData.get('cook_minutes'), { max: MAX_MINUTES }),
    difficulty: DIFFICULTIES.find((d) => d === one('difficulty')) ?? null,
    category: CATEGORIES.find((kind) => kind === one('category')) ?? null,
    source_url: one('source_url') || null,
    ...(untouched ? {} : { image_path: photo || null }),
    room_id: one('room_id') || null,
    ingredients,
    steps,
  }
}

// Whether a recipe is the way the form has it: it was saved, and only the answer
// got lost, with the signal say. Left empty, it's for one.
const isSaved = (recipe: RecipeWithChildren | null, formData: FormData): boolean => {
  const typed = typedValues(formData)
  return !!recipe && sameValues(recipeValues(recipe), { ...typed, servings: typed.servings.trim() || '1' })
}

// What the form is told when a recipe isn't saved: why, and what to send for the
// next press of Save to go through all the same. `seen`: someone else's changes
// have been told of, and are to be saved over (sent as `over`). `gone`: the
// recipe is no longer there, so it's to be saved as a new one. `folded`: what's
// wrong is in what the form keeps folded away.
export type SaveRecipeState = { error?: string; seen?: string; gone?: boolean; folded?: boolean } | null

export async function saveRecipe(before: SaveRecipeState, formData: FormData): Promise<SaveRecipeState> {
  const t = await getT()
  const id = (formData.get('id') as string | null) || null
  const refused = (error: string, folded = false) => ({ ...before, error, folded })

  // The save inside try/catch, so what can go wrong becomes a message on the
  // form. redirect()/revalidatePath() run AFTER, never inside the catch
  // (redirect throws NEXT_REDIRECT, which the catch must not swallow).
  let targetId: string
  try {
    let data = parseForm(formData)
    if (!data.title) return refused(t('form.titleNeeded'))
    // Pressed again, over someone else's changes or after they deleted it; or
    // gone on with some time after it was begun.
    if (before?.seen || before?.gone || formData.get('check_photos')) data = await withoutLostPhotos(data)
    if (id) {
      const had = await photosOf({ recipe: id })
      const saved = await updateRecipe(id, data, ((formData.get('over') ?? formData.get('seen')) as string | null) || null)
      if (saved.status === 'changed' && !isSaved(await getRecipe(id), formData)) {
        refresh() // for the form to have theirs, should they give their own up
        return { error: t('form.changedMeanwhile'), seen: saved.updatedAt }
      }
      if (saved.status === 'gone') return { error: t('form.recipeGone'), gone: true }
      targetId = id
      const kept = [...formData.getAll('image_path'), ...formData.getAll('step_image')]
      const left = had.filter((photo) => !kept.includes(photo))
      if (left.length) clearUnusedPhotos(left)
    } else {
      targetId = await createRecipe(data)
    }
  } catch (e: unknown) {
    if (e instanceof BadNumber) return refused(t('form.badNumber'), true)
    if (e instanceof TooLong) {
      const inDescription = (formData.get('description') as string | null)?.trim() === e.text
      return refused(t('form.tooLong', { start: e.text.slice(0, 30), n: e.max }), inDescription)
    }
    const code = (e as { code?: string })?.code
    // Not a member of the room it's for (any more).
    if (code === '42501') return refused(t('form.notInRoom'), true)
    if (code !== '23505') {
      console.error(e)
      return refused(t('form.saveFailed'))
    }
    const { title, room } = typedValues(formData)
    const there = id ? null : await getRecipeNamed(title.trim(), room || null).catch(() => null)
    if (!isSaved(there, formData)) return refused(t('form.duplicateName'))
    targetId = there!.id
  }

  revalidatePath(id ? `/recipes/${id}` : '/')
  // In place of the form, so Back goes to where it was opened from.
  redirect(`/recipes/${targetId}`, RedirectType.replace)
}

// A photo uploaded on a recipe's edit page is saved to it there and then, so
// leaving without pressing Save doesn't lose it.
export async function saveRecipeImageAction(recipeId: string, imagePath: string): Promise<{ ok: boolean }> {
  const had = await photosOf({ recipe: recipeId })
  const ok = await setRecipeImage(recipeId, imagePath)
  if (ok) {
    clearUnusedPhotos(had)
    revalidatePath(`/recipes/${recipeId}`)
  }
  return { ok }
}

// The heart on a recipe: one of your favourites, or not any more.
export async function setFavouriteAction(recipeId: string, on: boolean): Promise<Answer> {
  try {
    await setFavourite(recipeId, on === true)
  } catch (e) {
    // Deleted, or moved out of the room, since the page was opened.
    if (!['23503', '42501'].includes((e as { code?: string }).code ?? '')) throw e
    revalidatePath('/', 'layout')
    return { error: (await getT())('plan.recipeGone') }
  }
  revalidatePath('/', 'layout')
  return {}
}

// The sample recipes (lib/recipe/samples.ts) into an empty library of one's own,
// in the language they use: all of them, or none if it doesn't work out. One
// whose name is there already, from another phone a moment ago, is left out.
// `ids` are what was added, for the Undo.
export async function addSamplesAction(): Promise<Answer<{ ids: string[] }>> {
  const ids: string[] = []
  try {
    // The newest comes first in the library.
    for (const sample of samplesIn(await getLocale()).reverse()) {
      try {
        ids.push(await createRecipe(sample))
      } catch (e) {
        if ((e as { code?: string }).code !== '23505') throw e
      }
    }
  } catch (e) {
    if (ids.length) await deleteRecipes(ids).catch(console.error)
    throw e
  }
  revalidatePath('/', 'layout')
  return { ids }
}

export async function removeSamplesAction(ids: string[]): Promise<Answer> {
  await deleteRecipes(ids)
  revalidatePath('/', 'layout')
  return {}
}

export async function removeRecipe(id: string): Promise<Answer> {
  // Look up the recipe's room BEFORE deleting, so we refresh the correct list
  // and return the user to where they were (the room, not personal recipes).
  const recipe = await getRecipe(id)
  const roomId = recipe?.room_id ?? null
  await deleteRecipe(id)
  clearUnusedPhotos(recipe ? photosIn(recipe) : [])
  revalidatePath(`/recipes/${id}`)
  // In place of the recipe's page, which Back would find gone.
  if (roomId) {
    revalidatePath(`/rooms/${roomId}`)
    redirect(`/rooms/${roomId}`, RedirectType.replace)
  } else {
    revalidatePath('/')
    redirect('/?home=1', RedirectType.replace)
  }
}
