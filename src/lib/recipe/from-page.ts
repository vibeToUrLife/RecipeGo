import { readPage } from '@/lib/recipe/html'
import { findRecipe } from '@/lib/recipe/json-ld'
import { markedRecipe } from '@/lib/recipe/microdata'
import { normalizeRecipe } from '@/lib/recipe/normalize'
import type { ImportedRecipe } from '@/lib/recipe/types'
import { writtenRecipe } from '@/lib/recipe/written'

// The recipe on a page, as far as there is one. What's surest comes first: the
// page's data, then how its code is marked up, and for what's still missing,
// what it says to its readers.
export function recipeFrom(html: string, url: string): ImportedRecipe {
  const { title, jsonLd } = readPage(html)
  let recipe = normalizeRecipe(findRecipe(jsonLd) ?? {}, url)
  for (const [read, fromText] of [[markedRecipe], [writtenRecipe, true]] as const) {
    if (recipe.ingredients.length && recipe.instructions.length) break
    const found = read(html, title)
    if (!found) continue
    const more = normalizeRecipe(found, url)
    recipe = {
      name: recipe.name || more.name,
      servings: recipe.servings ?? more.servings,
      prepMinutes: recipe.prepMinutes ?? more.prepMinutes,
      cookMinutes: recipe.cookMinutes ?? more.cookMinutes,
      ingredients: recipe.ingredients.length ? recipe.ingredients : more.ingredients,
      instructions: recipe.instructions.length ? recipe.instructions : more.instructions,
      sourceUrl: url,
      fromText,
    }
  }
  return { ...recipe, name: recipe.name || title }
}
