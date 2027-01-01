import type { RecipeWithChildren } from '@/lib/db-types'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { parseIngredientLine } from '@/lib/recipe/parse-ingredient'

// What's in the recipe form's boxes, as text. The form is filled from a set of
// these: a recipe's, an import's, or what was typed before (lib/recipe/drafts.ts).
export interface RecipeFormValues {
  title: string
  description: string
  servings: string
  prep: string
  cook: string
  room: string
  difficulty: string
  // Empty: to be told from the recipe.
  category: string
  source: string
  photo: string
  // The photo it was opened with. One that's still that isn't sent, so it can't
  // take the place of one somebody else gave the recipe meanwhile.
  photoWas: string
  ingredients: { qty: string; unit: string; name: string }[]
  steps: { text: string; photo: string }[]
  // The recipe's updated_at when it was opened, for noticing that someone else
  // has saved it since. Empty for a new one.
  seen: string
}

const NO_INGREDIENT = { qty: '', unit: '', name: '' }
const NO_STEP = { text: '', photo: '' }
const text = (n: number | null | undefined) => n?.toString() ?? ''

export function blankValues(room: string | null | undefined): RecipeFormValues {
  return {
    title: '', description: '', servings: '', prep: '', cook: '', room: room ?? '', difficulty: '', category: '', source: '', photo: '', photoWas: '',
    ingredients: [NO_INGREDIENT], steps: [NO_STEP], seen: '',
  }
}

export function recipeValues(recipe: RecipeWithChildren): RecipeFormValues {
  return {
    title: recipe.title,
    description: recipe.description ?? '',
    servings: text(recipe.servings),
    prep: text(recipe.prep_minutes),
    cook: text(recipe.cook_minutes),
    room: recipe.room_id ?? '',
    difficulty: recipe.difficulty ?? '',
    category: recipe.category ?? '',
    source: recipe.source_url ?? '',
    photo: recipe.image_path ?? '',
    photoWas: recipe.image_path ?? '',
    ingredients: recipe.ingredients.map((i) => ({ qty: text(i.quantity), unit: i.unit ?? '', name: i.name })),
    steps: recipe.steps.map((s) => ({ text: s.text, photo: s.image_path ?? '' })),
    seen: recipe.updated_at,
  }
}

// An import takes the place of everything a recipe page can tell; what it can't
// (where it's kept, the difficulty, the kind of dish, a photo already added)
// stays as chosen, and so does the title, when a pasted text has none. From a
// page that couldn't be read there's only the link and its title, and nothing
// already typed is touched.
export function importedValues(imported: ImportedRecipe, typed: RecipeFormValues): RecipeFormValues {
  if (imported.needsManualEntry) {
    return { ...typed, title: typed.title || imported.name, source: imported.sourceUrl }
  }
  const ingredients = imported.structuredIngredients?.length
    ? imported.structuredIngredients
    : imported.ingredients.map(parseIngredientLine)
  return {
    ...typed,
    title: imported.name || typed.title,
    description: imported.description ?? '',
    servings: text(imported.servings),
    prep: text(imported.prepMinutes),
    cook: text(imported.cookMinutes),
    source: imported.sourceUrl,
    ingredients: ingredients.length ? ingredients.map((i) => ({ qty: text(i.quantity), unit: i.unit ?? '', name: i.name })) : [NO_INGREDIENT],
    steps: imported.instructions.length ? imported.instructions.map((step) => ({ text: step, photo: '' })) : [NO_STEP],
  }
}

// What the form holds right now.
export function typedValues(form: FormData): RecipeFormValues {
  const one = (name: string) => (form.get(name) as string | null) ?? ''
  const all = (name: string) => form.getAll(name) as string[]
  const units = all('ing_unit'), names = all('ing_name'), photos = all('step_image')
  return {
    title: one('title'),
    description: one('description'),
    servings: one('servings'),
    prep: one('prep_minutes'),
    cook: one('cook_minutes'),
    room: one('room_id'),
    difficulty: one('difficulty'),
    category: one('category'),
    source: one('source_url'),
    photo: one('image_path'),
    photoWas: one('image_path_was'),
    ingredients: all('ing_qty').map((qty, i) => ({ qty, unit: units[i] ?? '', name: names[i] ?? '' })),
    steps: all('step_text').map((step, i) => ({ text: step, photo: photos[i] ?? '' })),
    seen: one('seen'),
  }
}

// Whether an import would take away something typed: anything in the boxes it
// fills that wasn't there when the form was last filled.
export function wouldLose(typed: RecipeFormValues, filled: RecipeFormValues): boolean {
  const told = ({ title, description, servings, prep, cook, ingredients, steps }: RecipeFormValues) => JSON.stringify([
    [title, description, servings, prep, cook].map((v) => v.trim()),
    ingredients.filter((i) => i.name.trim() || i.qty.trim()),
    steps.filter((s) => s.text.trim() || s.photo),
  ])
  return told(typed) !== told(filled) && told(typed) !== told(blankValues(null))
}

// What was typed before, over the recipe as it is now. That may have another photo
// since: of the one typed, only a photo that isn't in the recipe yet counts.
export const typedOver = (now: RecipeFormValues, typed: RecipeFormValues): RecipeFormValues =>
  typed.photo === typed.photoWas ? { ...typed, photo: now.photo, photoWas: now.photoWas } : typed

// Whether there's something in the boxes that none of these has. As the page comes
// to life, that's what was typed before it did. The browser puts back what was
// in some of them by itself, when a page is loaded again.
export function isNew(typed: RecipeFormValues, known: RecipeFormValues[]): boolean {
  const told = ({ title, description, servings, prep, cook, room, difficulty, category, ingredients, steps }: RecipeFormValues) => [
    ...Object.entries({ title: oneLine(title), description, servings, prep, cook, room, difficulty, category }).map(([box, text]) => `${box} ${plain(text)}`),
    ...ingredients.filter((i) => i.name.trim() || i.qty.trim()).map((i) => `ingredient ${oneLine(i.name)} ${i.qty} ${i.unit}`),
    ...steps.filter((s) => s.text.trim()).map((s) => `step ${plain(s.text)}`),
  ]
  const all = new Set(known.flatMap(told))
  return told(typed).some((part) => !all.has(part))
}

// Whether two of them come to the same recipe. A row with nothing in it, and a
// space at the end, are nothing; nor does a box tell one way to end a line from
// the other, or keep any where there's room for one line only.
const plain = (text: string) => text.replace(/\r\n?/g, '\n').trim()
const oneLine = (text: string) => text.replace(/[\r\n]/g, '').trim()
export function sameValues(one: RecipeFormValues, other: RecipeFormValues): boolean {
  const told = (v: RecipeFormValues) => JSON.stringify([
    [oneLine(v.title), ...[v.description, v.servings, v.prep, v.cook, v.room, v.difficulty, v.category, v.source, v.photo].map(plain)],
    v.ingredients.filter((i) => i.name.trim() || i.qty.trim()).map((i) => [oneLine(i.name), i.qty, i.unit]),
    v.steps.filter((s) => s.text.trim() || s.photo).map((s) => [plain(s.text), s.photo]),
  ])
  return told(one) === told(other)
}
