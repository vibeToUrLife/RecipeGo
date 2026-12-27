import { NextResponse } from 'next/server'
import { fetchHtml, PageProblem } from '@/lib/recipe/fetch-html'
import { readPage } from '@/lib/recipe/html'
import { findRecipe } from '@/lib/recipe/json-ld'
import { normalizeRecipe } from '@/lib/recipe/normalize'
import { isBlockedImportUrl } from '@/lib/recipe/url-guard'
import { createClient } from '@/utils/supabase/server'
import { rateLimit } from '@/lib/rate-limit'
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

function ingredientLine(i: { name: string; quantity: number | null; unit: string | null }): string {
  const qty = i.quantity != null ? String(i.quantity) : ''
  const unit = qty ? (i.unit ?? '') : '' // a bare unit can't be reconstructed by the parser
  return [qty, unit, i.name].map((p) => (p ?? '').toString().trim()).filter(Boolean).join(' ')
}

async function importSharedRecipe(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rid: string,
  url: string,
): Promise<ImportedRecipe | null> {
  const { data, error } = await supabase.rpc('get_shareable_recipe', { rid })
  if (error || !data) return null
  const r = data as {
    title: string | null
    description: string | null
    servings: number | null
    prep_minutes: number | null
    cook_minutes: number | null
    source_url: string | null
    ingredients: { name: string; quantity: number | null; unit: string | null }[]
    steps: string[]
  }
  const ings = r.ingredients ?? []
  return {
    name: r.title ?? '',
    description: r.description ?? undefined,
    servings: r.servings ?? null,
    prepMinutes: r.prep_minutes ?? undefined,
    cookMinutes: r.cook_minutes ?? undefined,
    ingredients: ings.map(ingredientLine).filter(Boolean), // string fallback
    structuredIngredients: ings, // preferred — no lossy round-trip
    instructions: (r.steps ?? []).filter(Boolean),
    sourceUrl: url,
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

  // The proxy gates this route to signed-in users, so there's always one,
  // unless there was no getting an answer. The user id is the per-user
  // rate-limit key, so one account can't turn the import endpoint into an
  // SSRF/DoS amplifier.
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Couldn’t check who you are' }, { status: 503 })
  const limit = rateLimit(`import:${user.id}`, 10, 60_000)
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many imports — please slow down.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
    )
  }

  // A shared RecipeGo link → read the recipe directly (share-by-link).
  // Use the proxy-set host, never the client-controlled Host header.
  const rid = internalRecipeId(url, req.headers.get('x-forwarded-host') ?? req.headers.get('host'))
  if (rid) {
    const shared = await importSharedRecipe(supabase, rid, url)
    return shared ? NextResponse.json(shared) : byHand(url, { problem: 'missing' })
  }

  try {
    const page = readPage(await fetchHtml(url))
    const found = findRecipe(page.jsonLd)
    const recipe = found && normalizeRecipe(found, url, page.title)
    // One that only says its name, or its rating, is no help either.
    if (recipe?.ingredients.length || recipe?.instructions.length) return NextResponse.json(recipe)
    return byHand(url, { name: recipe?.name || page.title })
  } catch (e) {
    return byHand(url, { problem: e instanceof PageProblem ? e.problem : undefined })
  }
}
