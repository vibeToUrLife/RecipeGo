import { describe, it, expect, vi, beforeEach } from 'vitest'
import { argsOf, asked, fakeDb, type Query } from './fake-db'

// recipes.ts imports 'server-only' (a build-time guard against client bundling);
// it throws outside a server environment, so neutralise it here.
vi.mock('server-only', () => ({}))

const db = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => db.client }))
import { createRecipe, getRecipe, getSharedRecipe, listLibraryRecipes, listRecipesWithIngredients, setFavourite, setRecipeImage, updateRecipe } from '@/lib/data/recipes'
import type { RecipeFormData } from '@/lib/db-types'

const ME = '11111111-2222-4333-8444-555555555555'
const mine = `${ME}/0f8a4c2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b.jpg`

let queries: Query[]
function answering(answer: (q: Query) => { data?: unknown; error?: unknown }, user: { id: string } | null = { id: ME }) {
  const fake = fakeDb(answer, user)
  db.client = fake.client
  queries = fake.queries
}
beforeEach(() => answering(() => ({ data: [] })))

describe('getRecipe', () => {
  it('finds nothing for a link that lost a letter, which the database would call an error', async () => {
    answering(() => ({ error: { code: '22P02', message: 'invalid input syntax for type uuid' } }))
    for (const id of [ME.slice(0, -1), 'soup', `${ME} `]) expect(await getRecipe(id)).toBeNull()
    await expect(getRecipe(ME)).rejects.toMatchObject({ code: '22P02' })
  })

  const soup = { id: 'r1', title: 'Miso Soup', category: null, ingredients: [], steps: [], recipe_favourites: [] }
  it('says what kind of dish it is: the one picked, or else what it’s told to be', async () => {
    answering(() => ({ data: { ...soup } }))
    expect(await getRecipe(ME)).toEqual({ id: 'r1', title: 'Miso Soup', category: null, ingredients: [], steps: [], kind: 'soup', favourite: false })
    answering(() => ({ data: { ...soup, category: 'drink' } }))
    expect(await getRecipe(ME)).toMatchObject({ category: 'drink', kind: 'drink' })
  })

  it('says whether it’s one of your favourites', async () => {
    answering(() => ({ data: { ...soup, recipe_favourites: [{ user_id: ME }] } }))
    expect(await getRecipe(ME)).toMatchObject({ favourite: true })
  })
})

describe('setFavourite', () => {
  it('marks a recipe, however often it’s asked, and takes the mark off again', async () => {
    await setFavourite('r1', true)
    await setFavourite('r1', false)
    expect(queries.map((q) => q.on)).toEqual(['recipe_favourites', 'recipe_favourites'])
    expect(argsOf(queries[0], 'upsert')).toEqual([{ recipe_id: 'r1' }, { onConflict: 'user_id,recipe_id', ignoreDuplicates: true }])
    expect(argsOf(queries[1], 'delete')).toBeDefined()
    expect(asked(queries[1], 'eq', 'recipe_id', 'r1')).toBe(true)
  })

  it('passes an error on', async () => {
    answering(() => ({ error: { code: '23503' } }))
    await expect(setFavourite('r1', true)).rejects.toMatchObject({ code: '23503' })
  })
})

describe('getSharedRecipe', () => {
  it('gives what a copy is made of, amounts and all', async () => {
    answering(() => ({ data: {
      title: 'Laksa', description: null, servings: 2, prep_minutes: null, cook_minutes: 40, source_url: null,
      ingredients: [{ name: 'prawns', quantity: 0.333, unit: 'kg' }], steps: ['Boil.', '', 'Serve.'],
    } }))
    expect(await getSharedRecipe(ME, 'https://recipego.example/recipes/1')).toEqual({
      name: 'Laksa', servings: 2, cookMinutes: 40, sourceUrl: 'https://recipego.example/recipes/1',
      ingredients: [], structuredIngredients: [{ name: 'prawns', quantity: 0.333, unit: 'kg' }],
      instructions: ['Boil.', 'Serve.'], // the one in between was only a photo, which isn't shared
    })
  })

  it('finds nothing for a recipe that’s gone or a link that lost a letter, but says when it couldn’t look', async () => {
    answering(() => ({ data: null }))
    expect(await getSharedRecipe(ME)).toBeNull()
    answering(() => ({ error: { code: '22P02' } }))
    expect(await getSharedRecipe(ME.slice(0, -1))).toBeNull()
    await expect(getSharedRecipe(ME)).rejects.toMatchObject({ code: '22P02' })
  })
})

describe('setRecipeImage', () => {
  const saved = () => queries.map((q) => argsOf(q, 'update')?.[0]).filter(Boolean)
  beforeEach(() => answering(() => ({ data: [{ id: 'r1' }] })))

  it('saves a photo uploaded to your own folder, and nothing else about the recipe', async () => {
    expect(await setRecipeImage('r1', mine)).toBe(true)
    // Its updated_at least of all: the form that's open would take that for
    // someone else having changed the recipe.
    expect(saved()).toEqual([{ image_path: mine }])
  })

  it.each([
    ['someone else’s folder', 'aaaaaaaa-2222-4333-8444-555555555555/0f8a4c2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b.jpg'],
    ['a path that climbs out of yours', '11111111-2222-4333-8444-555555555555/../x/0f8a4c2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b.jpg'],
    ['a file type uploads never have', '11111111-2222-4333-8444-555555555555/0f8a4c2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b.svg'],
  ])('refuses a photo from %s, without touching the recipe', async (_, path) => {
    expect(await setRecipeImage('r1', path)).toBe(false)
    expect(saved()).toEqual([])
  })

  it('reports nothing saved when the recipe isn’t yours to change (no row updated)', async () => {
    answering(() => ({ data: [] }))
    expect(await setRecipeImage('r1', mine)).toBe(false)
  })

  it('refuses when signed out', async () => {
    answering(() => ({ data: [{ id: 'r1' }] }), null)
    expect(await setRecipeImage('r1', mine)).toBe(false)
    expect(saved()).toEqual([])
  })
})

describe('saving a recipe', () => {
  const input: RecipeFormData = {
    title: 'Soup', description: null, servings: 2, prep_minutes: null, cook_minutes: 20, difficulty: null, category: 'soup', source_url: null, room_id: 'room-1',
    ingredients: [{ name: 'leek', quantity: 2, unit: null, category: 'Produce', position: 0 }],
    steps: [{ step_number: 1, text: 'Boil', image_path: null }],
  }
  const { ingredients, steps, ...recipe } = input

  // One call to one function, so a connection that drops can't leave a recipe
  // that has lost its ingredients.
  it('sends it whole, in one request', async () => {
    answering(() => ({ data: { status: 'saved', id: 'r1' } }))
    expect(await updateRecipe('r1', input, 'then')).toEqual({ status: 'saved', id: 'r1' })
    expect(queries).toHaveLength(1)
    expect(queries[0].on).toBe('save_recipe')
    expect(argsOf(queries[0], 'rpc')).toEqual([
      { p_id: 'r1', p_recipe: recipe, p_ingredients: ingredients, p_steps: steps, p_seen: 'then' },
    ])
  })

  it('says so when someone else saved it since, with how it is now', async () => {
    answering(() => ({ data: { status: 'changed', id: 'r1', updated_at: 'now' } }))
    expect(await updateRecipe('r1', input, 'then')).toEqual({ status: 'changed', updatedAt: 'now' })
  })

  it('says so when it’s no longer there', async () => {
    answering(() => ({ data: { status: 'gone' } }))
    expect(await updateRecipe('r1', input, 'then')).toEqual({ status: 'gone' })
  })

  it('makes a new one, answering with its id', async () => {
    answering(() => ({ data: { status: 'saved', id: 'r9' } }))
    expect(await createRecipe({ ...input, image_path: mine })).toBe('r9')
    expect(argsOf(queries[0], 'rpc')).toMatchObject([{ p_id: null, p_recipe: { title: 'Soup', image_path: mine }, p_seen: null }])
  })

  it('passes an error on', async () => {
    const taken = { code: '23505' }
    answering(() => ({ error: taken }))
    await expect(createRecipe(input)).rejects.toBe(taken)
  })
})

describe('listLibraryRecipes', () => {
  it('fetches each recipe in one request with all it’s found by: ingredients, kind, and whether it’s a favourite', async () => {
    answering(() => ({
      data: [
        { id: 'r1', title: 'Roast Chicken', category: null, ingredients: [{ name: 'chicken' }, { name: 'lemon' }], recipe_favourites: [{ user_id: ME }] },
        { id: 'r2', title: 'Toast', category: 'other', ingredients: null, recipe_favourites: [] },
      ],
    }))
    const recipes = await listLibraryRecipes('room-1')
    expect(queries).toHaveLength(1)
    expect(argsOf(queries[0], 'select')![0]).toMatch(/ingredients\(name\), recipe_favourites\(user_id\)$/)
    expect(asked(queries[0], 'eq', 'room_id', 'room-1')).toBe(true)
    expect(recipes).toEqual([
      { id: 'r1', title: 'Roast Chicken', ingredient_names: ['chicken', 'lemon'], kind: 'meat', favourite: true },
      // Told by its name it would be a staple.
      { id: 'r2', title: 'Toast', ingredient_names: [], kind: 'other', favourite: false },
    ])
  })
})

describe('listRecipesWithIngredients', () => {
  // Asked for apart, by the recipes' ids, the ingredients of 215 recipes made
  // an address too long to send, and of any number past 1000 the rest were
  // left out.
  it('fetches the ingredients along with the recipes, not by their ids', async () => {
    answering(() => ({ data: [{ id: 'r1', title: 'Toast', room_id: null, ingredients: [{ name: 'bread' }] }] }))
    expect(await listRecipesWithIngredients()).toEqual([{ id: 'r1', title: 'Toast', room_id: null, kind: 'staple', ingredients: ['bread'] }])
    expect(queries.map((q) => q.on)).toEqual(['recipes'])
    expect(asked(queries[0], 'is', 'room_id', null)).toBe(true)
  })

  // For the picture in place of a photo.
  it('says what kind of dish each is: as it was filed, or by its name and ingredients', async () => {
    answering(() => ({ data: [
      { id: 'r1', title: 'Toast', category: 'dessert', ingredients: [{ name: 'bread' }] },
      { id: 'r2', title: '番茄蛋花汤', category: null, ingredients: null },
    ] }))
    expect((await listRecipesWithIngredients()).map((r) => r.kind)).toEqual(['dessert', 'soup'])
  })
})

describe('a collection of more than 1000 recipes', () => {
  // The database hands over 1000 rows at most.
  it.each([['listLibraryRecipes', listLibraryRecipes], ['listRecipesWithIngredients', listRecipesWithIngredients]] as const)(
    'is fetched to the end by %s', async (_, list) => {
      const all = Array.from({ length: 2300 }, (_, i) => ({ id: `r${i}`, title: 'Soup' }))
      answering((q) => {
        const [from, to] = argsOf(q, 'range') as [number, number]
        return { data: all.slice(from, Math.min(to + 1, from + 1000)) }
      })
      expect((await list()).map((r) => r.id)).toEqual(all.map((r) => r.id))
      expect(queries).toHaveLength(3)
    })
})
