import type { HomeThing } from '@/lib/cook/match'
import type { RecipeWithChildren } from '@/lib/db-types'

// As it's sent, a map isn't.
export type SentRecipe = RecipeWithChildren & { atHome: [name: string, things: HomeThing[]][] }
export type PlannedRecipe = RecipeWithChildren & { atHome: Map<string, HomeThing[]> }

// A planned meal's recipe, from the server; null if it isn't there any more.
// Fetched, not asked of a server action: those go one at a time, so that on a
// weak signal the meal's ✓, tapped while its recipe was still on its way, waited
// for that, and never got there if the page was left.
export async function getPlannedRecipe(id: string): Promise<PlannedRecipe | null> {
  const res = await fetch(`/api/planned-recipe/${id}`)
  if (!res.ok) throw new Error(`No recipe: ${res.status}`)
  const sent = await res.json() as SentRecipe | null
  return sent && { ...sent, atHome: new Map(sent.atHome) }
}
