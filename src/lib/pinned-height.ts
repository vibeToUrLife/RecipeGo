// How much of the screen is taken by what's pinned to its top, the header, and
// to its foot, a phone's bar of pages. What sits just inside them starts here:
// a card scrolled to, the recipe search, the parts of the screen that scroll
// the page for a meal carried into them. Nothing for one that isn't shown (the
// bar from lg up).
export const pinnedHeight = () => taken('header')
export const pinnedFoot = () => taken('[data-bottom-nav]')

function taken(what: string): number {
  return document.querySelector<HTMLElement>(what)?.offsetHeight ?? 0
}
