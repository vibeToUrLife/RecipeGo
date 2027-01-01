import 'server-only'
import { createClient } from '@/utils/supabase/server'
import type { Recipe, LibraryRecipe, RecipeWithChildren, RecipeFormData } from '@/lib/db-types'
import type { RecipeIngredients } from '@/lib/cook/match'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { guessCategory } from '@/lib/recipe/guess-category'
import { isUuid } from '@/lib/is-uuid'

// The database hands over at most 1000 rows a request and leaves the rest out
// without saying so, so a longer list is fetched a thousand at a time.
const MOST_ROWS = 1000
async function everyRow<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + MOST_ROWS - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data ?? []).length < MOST_ROWS) return rows
  }
}

// Marks are read back only by whoever made them, so any there is is yours.
type Mark = { user_id: string }

// Your own recipes, or a room's, the newest first, with what they're searched
// and filtered by. It's all one request: PostgREST embeds the ingredients and
// the favourite mark through their recipe_id.
export async function listLibraryRecipes(roomId: string | null = null): Promise<LibraryRecipe[]> {
  const supabase = await createClient()
  type Row = Omit<LibraryRecipe, 'ingredient_names' | 'kind' | 'favourite'> & Pick<Recipe, 'category'>
    & { ingredients: { name: string }[] | null; recipe_favourites: Mark[] | null }
  const rows = await everyRow<Row>((from, to) => {
    const q = supabase
      .from('recipes')
      .select('id, title, image_path, servings, prep_minutes, cook_minutes, category, ingredients(name), recipe_favourites(user_id)')
      .order('created_at', { ascending: false }).order('id')
      .order('position', { referencedTable: 'ingredients' })
      .range(from, to)
    return roomId ? q.eq('room_id', roomId) : q.is('room_id', null)
  })
  return rows.map(({ category, ingredients, recipe_favourites: marks, ...recipe }) => {
    const names = (ingredients ?? []).map((i) => i.name)
    return { ...recipe, kind: category ?? guessCategory(recipe.title, names), favourite: !!marks?.length, ingredient_names: names }
  })
}

// Recipes (with just their ingredient names) for the "What can I cook?" planner,
// scoped to one context: personal recipes (roomId null) or a single room. RLS
// also scopes the query. The names come embedded, as in listLibraryRecipes:
// asked for on their own, by the recipes' ids, there were too many ids for one
// request from about 215 recipes on, and past 1000 names the rest were missing.
export async function listRecipesWithIngredients(
  roomId: string | null = null,
): Promise<RecipeIngredients[]> {
  const supabase = await createClient()
  type Row = Pick<Recipe, 'id' | 'title' | 'room_id' | 'image_path' | 'category'> & { ingredients: { name: string }[] | null }
  const rows = await everyRow<Row>((from, to) => {
    const q = supabase.from('recipes').select('id, title, room_id, image_path, category, ingredients(name)').order('id').range(from, to)
    return roomId ? q.eq('room_id', roomId) : q.is('room_id', null)
  })
  return rows.map(({ category, ...recipe }) => {
    const names = (recipe.ingredients ?? []).map((i) => i.name)
    return { ...recipe, kind: category ?? guessCategory(recipe.title, names), ingredients: names }
  })
}

export async function getRecipe(id: string): Promise<RecipeWithChildren | null> {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('recipes')
    .select('*, ingredients(*), steps(*), recipe_favourites(user_id)')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const { recipe_favourites: marks, ...recipe } = data as Omit<RecipeWithChildren, 'kind' | 'favourite'> & { recipe_favourites: Mark[] | null }
  const ingredients = (recipe.ingredients ?? []).sort((a, b) => a.position - b.position)
  return {
    ...recipe,
    ingredients,
    steps: (recipe.steps ?? []).sort((a, b) => a.step_number - b.step_number),
    kind: recipe.category ?? guessCategory(recipe.title, ingredients.map((i) => i.name)),
    favourite: !!marks?.length,
  }
}

// The recipe of that name in a room, or among one's own. There's only ever one.
export async function getRecipeNamed(title: string, roomId: string | null): Promise<RecipeWithChildren | null> {
  const named = (await createClient()).from('recipes').select('id').eq('title', title)
  const { data, error } = await (roomId ? named.eq('room_id', roomId) : named.is('room_id', null)).maybeSingle()
  if (error) throw error
  return data && getRecipe((data as { id: string }).id)
}

// Marks a recipe as one of your favourites, or takes the mark off. Either way
// it's the same however often it's asked.
export async function setFavourite(recipeId: string, on: boolean): Promise<void> {
  const supabase = await createClient()
  const marks = supabase.from('recipe_favourites')
  const { error } = on
    ? await marks.upsert({ recipe_id: recipeId }, { onConflict: 'user_id,recipe_id', ignoreDuplicates: true })
    : await marks.delete().eq('recipe_id', recipeId)
  if (error) throw error
}

// A recipe as its Share link gives it out: for anyone signed in who has the
// link to read, and to take a copy of (see get_shareable_recipe in the
// database). The link is kept as where the copy is from.
export async function getSharedRecipe(id: string, link = ''): Promise<ImportedRecipe | null> {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_shareable_recipe', { rid: id })
  if (error) throw error
  if (!data) return null
  const r = data as Pick<Recipe, 'title' | 'description' | 'servings' | 'prep_minutes' | 'cook_minutes'> & {
    ingredients: { name: string; quantity: number | null; unit: string | null }[]
    steps: string[]
  }
  return {
    name: r.title,
    description: r.description ?? undefined,
    servings: r.servings,
    prepMinutes: r.prep_minutes ?? undefined,
    cookMinutes: r.cook_minutes ?? undefined,
    ingredients: [],
    structuredIngredients: r.ingredients,
    instructions: r.steps.filter(Boolean),
    sourceUrl: link,
  }
}

// What came of saving a recipe (see save_recipe in the database, which does all
// of it or none).
export type SavedRecipe =
  | { status: 'saved'; id: string }
  // Deleted since it was opened, or no longer yours to change.
  | { status: 'gone' }
  // Someone else saved it since; updatedAt is how it is now, to be sent as
  // `seen` if it's to be saved over all the same.
  | { status: 'changed'; updatedAt: string }

export async function createRecipe(input: RecipeFormData): Promise<string> {
  const saved = await saveRecipe(null, input, null)
  if (saved.status !== 'saved') throw new Error('Recipe not created')
  return saved.id
}

// `seen` is the recipe's updated_at when it was opened for editing. A photo left
// out of the input stays as it is.
export async function updateRecipe(id: string, input: RecipeFormData, seen: string | null): Promise<SavedRecipe> {
  return saveRecipe(id, input, seen)
}

async function saveRecipe(id: string | null, input: RecipeFormData, seen: string | null): Promise<SavedRecipe> {
  const { ingredients, steps, ...recipe } = input
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('save_recipe', {
    p_id: id,
    p_recipe: recipe,
    p_ingredients: ingredients,
    p_steps: steps,
    p_seen: seen,
  })
  if (error) throw error
  const answer = data as { status: 'saved' | 'gone' | 'changed'; id: string; updated_at: string }
  if (answer.status === 'saved') return { status: 'saved', id: answer.id }
  if (answer.status === 'changed') return { status: 'changed', updatedAt: answer.updated_at }
  return { status: 'gone' }
}

// Gives a recipe a photo just uploaded, on its own, so it sticks without a Save.
// Only a key the way ImageUpload files it, in the signed-in user's own folder,
// is taken; RLS decides whether they may change this recipe, and one they can't
// updates no rows. Its updated_at stays: whoever has the recipe open to edit
// (which is where photos are added) loses nothing of this by saving, and mustn't
// be told that someone else changed it. Returns whether the photo was saved.
export async function setRecipeImage(id: string, imagePath: string): Promise<boolean> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !new RegExp(`^${user.id}/[0-9a-f-]{36}\\.(jpg|png|webp)$`).test(imagePath)) return false
  const { data, error } = await supabase
    .from('recipes')
    .update({ image_path: imagePath })
    .eq('id', id)
    .select('id')
  return !error && (data?.length ?? 0) > 0
}

export const deleteRecipe = (id: string): Promise<void> => deleteRecipes([id])

export async function deleteRecipes(ids: string[]): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('recipes').delete().in('id', ids)
  if (error) throw error
}
