import { NextResponse } from 'next/server'
import { atHomeOf } from '@/lib/data/pantry'
import { getRecipe } from '@/lib/data/recipes'
import type { SentRecipe } from '@/lib/plan/planned-recipe'

// A planned meal's recipe, for its pop-up (lib/plan/planned-recipe.ts), with what
// there is at home of its ingredients. Who may see it is up to the database.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipe = await getRecipe((await params).id)
  const sent: SentRecipe | null = recipe && { ...recipe, atHome: [...await atHomeOf(recipe)] }
  return NextResponse.json(sent, { headers: { 'Cache-Control': 'private, no-store' } })
}
