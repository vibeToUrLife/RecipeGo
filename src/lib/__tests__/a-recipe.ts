import type { LibraryRecipe } from '@/lib/db-types'

// A recipe as the lists have it, but for what a test says about it.
export const aRecipe = (over: Partial<LibraryRecipe> = {}): LibraryRecipe => ({
  id: 'r1', title: 'Roast Chicken', image_path: null, servings: 4, prep_minutes: null, cook_minutes: null,
  kind: 'other', favourite: false, ingredient_names: [], ...over,
})
