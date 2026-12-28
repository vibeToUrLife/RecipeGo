// What kind of dish a recipe is for, to find it by: one of these, picked in its
// form, or else told from its name and ingredients (see guess-category.ts).
export const CATEGORIES = ['meat', 'seafood', 'egg', 'vegetable', 'soup', 'staple', 'dessert', 'drink', 'sauce', 'other'] as const
export type Category = (typeof CATEGORIES)[number]
