// The biggest numbers and longest texts a recipe takes, well past any real one.
// The database's own limits are an error that says nothing to anyone.
export const MAX_SERVINGS = 1000
export const MAX_MINUTES = 100_000 // about ten weeks
export const MAX_QUANTITY = 100_000
export const MAX_TITLE = 200
export const MAX_INGREDIENT = 500
export const MAX_TEXT = 10_000 // what it's about, or one of its steps
// And of a text to find a recipe in: a whole page, copied, is mostly below it.
export const MAX_PASTED = 100_000
