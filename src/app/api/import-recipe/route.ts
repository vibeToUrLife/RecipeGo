import { NextResponse } from 'next/server'
import { fetchHtml, PageProblem } from '@/lib/recipe/fetch-html'
import { recipeFrom } from '@/lib/recipe/from-page'
import { isBlockedImportUrl } from '@/lib/recipe/url-guard'
import { createClient } from '@/utils/supabase/server'
import { getSharedRecipe } from '@/lib/data/recipes'
import type { ImportedRecipe, ImportProblem } from '@/lib/recipe/types'

export const runtime = 'nodejs'

const RECIPE_PATH_RE = /^\/recipes\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/

// If the URL is one of our OWN recipe pages, return its id (so a shared
// RecipeGo link can be imported without scraping the auth-gated HTML).
// reqHost must be a server-controlled value, not the client-supplied Host.
function internalRecipeId(url: string, reqHost: string | null): string | null {
  try {
    const u = new URL(url)
    if (!reqHost || u.host !== reqHost) return null
    const m = u.pathname.match(RECIPE_PATH_RE)
    return m ? m[1] : null
  } catch {
    return null
  }
}

// No recipe to give: the form says why, and that it's to be typed in.
function byHand(url: string, { name = '', problem }: { name?: string; problem?: ImportProblem } = {}) {
  return NextResponse.json({
    needsManualEntry: true, problem, name, servings: null, ingredients: [], instructions: [], sourceUrl: url,
  } satisfies ImportedRecipe)
}

export async function POST(req: Request) {
  let url: string
  try {
    const body = await req.json()
    url = body.url
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
  if (!url || isBlockedImportUrl(url)) {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 })
  }

  // Ten a minute each, so that no account can have the server fetch page after
  // page. The database counts them, for whoever is asking, and says how many
  // seconds are left to wait. The proxy gates this route to signed-in users, so
  // it only fails when there's no reaching the database.
  const supabase = await createClient()
  const { data: wait, error } = await supabase.rpc('take_import_turn')
  if (error) {
    console.error('Could not count an import', error)
    return NextResponse.json({ error: 'Couldn’t check who you are' }, { status: 503 })
  }
  if (wait > 0) {
    return NextResponse.json(
      { error: 'Too many imports — please slow down.' },
      { status: 429, headers: { 'Retry-After': String(wait) } },
    )
  }

  // A shared RecipeGo link → read the recipe directly (share-by-link).
  // Use the proxy-set host, never the client-controlled Host header.
  const rid = internalRecipeId(url, req.headers.get('x-forwarded-host') ?? req.headers.get('host'))

  try {
    if (rid) {
      const shared = await getSharedRecipe(rid, url)
      return shared ? NextResponse.json(shared) : byHand(url, { problem: 'missing' })
    }
    const recipe = recipeFrom(await fetchHtml(url), url)
    // One that only says its name, or its rating, is no help either.
    return recipe.ingredients.length || recipe.instructions.length ? NextResponse.json(recipe) : byHand(url, recipe)
  } catch (e) {
    return byHand(url, { problem: e instanceof PageProblem ? e.problem : undefined })
  }
}
