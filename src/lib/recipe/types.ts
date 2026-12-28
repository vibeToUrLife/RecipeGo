// Why there's no recipe from a page: it isn't given to anything but a browser,
// isn't there, couldn't be got at, or isn't a web page. Not said when it could
// be read and there's just no recipe in it to be found.
export type ImportProblem = 'refused' | 'missing' | 'unreachable' | 'notAPage'

export interface ImportedRecipe {
  name: string
  description?: string
  servings: number | null
  prepMinutes?: number
  cookMinutes?: number
  ingredients: string[]
  // Pre-parsed ingredients (used by the share-by-link path so we don't lose
  // data round-tripping through string parsing). Preferred over `ingredients`.
  structuredIngredients?: { name: string; quantity: number | null; unit: string | null }[]
  instructions: string[]
  sourceUrl: string
  fromText?: boolean // read from what the page says, with no data in it to go by
  pasted?: boolean // read from a text that was pasted
  needsManualEntry?: boolean
  problem?: ImportProblem // with needsManualEntry
}
