import { NextResponse } from 'next/server'
import { fetchHtml, PageProblem } from '@/lib/recipe/fetch-html'
import { recipeFrom } from '@/lib/recipe/from-page'
import { asLink, linkIn } from '@/lib/recipe/link'
import { pastedRecipe } from '@/lib/recipe/pasted'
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
const byHand = (url: string, { name = '', problem }: { name?: string; problem?: ImportProblem } = {}): ImportedRecipe =>
  ({ needsManualEntry: true, problem, name, servings: null, ingredients: [], instructions: [], sourceUrl: url })

const refuse = (status: number, error: string, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers })

// The recipe a link leads to, or the answer that says why it wasn't looked for.
async function atLink(req: Request, url: string): Promise<ImportedRecipe | NextResponse> {
  if (isBlockedImportUrl(url)) return refuse(400, 'Invalid URL')

  // Ten a minute each, so that no account can have the server fetch page after
  // page. The database counts them, for whoever is asking, and says how many
  // seconds are left to wait. The proxy gates this route to signed-in users, so
  // it only fails when there's no reaching the database.
  const supabase = await createClient()
  const { data: wait, error } = await supabase.rpc('take_import_turn')
  if (error) {
    console.error('Could not count an import', error)
    return refuse(503, 'Couldn’t check who you are')
  }
  if (wait > 0) return refuse(429, 'Too many imports — please slow down.', { 'Retry-After': String(wait) })

  // A shared RecipeGo link → read the recipe directly (share-by-link).
  // Use the proxy-set host, never the client-controlled Host header.
  const rid = internalRecipeId(url, req.headers.get('x-forwarded-host') ?? req.headers.get('host'))

  try {
    if (rid) return (await getSharedRecipe(rid, url)) ?? byHand(url, { problem: 'missing' })
    const recipe = recipeFrom(await fetchHtml(url), url)
    // One that only says its name, or its rating, is no help either.
    return recipe.ingredients.length || recipe.instructions.length ? recipe : byHand(url, recipe)
  } catch (e) {
    return byHand(url, { problem: e instanceof PageProblem ? e.problem : undefined })
  }
}

const answer = (found: ImportedRecipe | NextResponse) => (found instanceof NextResponse ? found : NextResponse.json(found))
const isWhole = (recipe: ImportedRecipe) => recipe.ingredients.length > 0 && recipe.instructions.length > 0

// What was pasted into the import box: a link, or a text with the recipe in it.
export async function POST(req: Request) {
  let pasted: unknown
  try {
    const { text, url } = await req.json()
    pasted = text ?? url // `url` from a page that was open since before there could be text
  } catch {
    return refuse(400, 'Invalid body')
  }
  if (typeof pasted !== 'string' || !pasted.trim()) return refuse(400, 'Nothing to import')

  const link = asLink(pasted)
  if (link) return answer(await atLink(req, link))

  const recipe = pastedRecipe(pasted)
  if (recipe && isWhole(recipe)) return answer(recipe)
  // A message may have only half of it, or none, and say where the rest is.
  const more = linkIn(pasted)
  const page = more ? await atLink(req, more) : null
  if (page && (!recipe || (!(page instanceof NextResponse) && isWhole(page)))) return answer(page)
  return recipe ? answer(recipe) : refuse(422, 'No recipe in it')
}
