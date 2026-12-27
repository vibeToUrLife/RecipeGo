import { read } from '@/lib/recipe/html'
import { told, type JsonLdNode } from '@/lib/recipe/json-ld'

// What pages called the parts of a recipe before there was JSON-LD, and some
// still do: in microdata (itemprop="recipeIngredient"), and in microformats
// (class="ingredient").
const ITEMPROPS: Record<string, string> = {
  name: 'name', recipeyield: 'recipeYield', preptime: 'prepTime', cooktime: 'cookTime',
  recipeingredient: 'recipeIngredient', ingredients: 'recipeIngredient', ingredient: 'recipeIngredient',
  recipeinstructions: 'recipeInstructions', instructions: 'recipeInstructions',
}
const CLASSES: Record<string, string> = {
  fn: 'name', yield: 'recipeYield', preptime: 'prepTime', cooktime: 'cookTime',
  ingredient: 'recipeIngredient', instructions: 'recipeInstructions', instruction: 'recipeInstructions',
  'p-name': 'name', 'p-yield': 'recipeYield', 'p-ingredient': 'recipeIngredient', 'e-instructions': 'recipeInstructions',
}

const EMPTY = new Set('area base br col embed hr img input link meta param source track wbr'.split(' ')) // tags with nothing in them
const IN_A_ROW = new Set('a b em i label small span strong td'.split(' '))

type Parts = Record<string, string[]>
interface Element { tag: string; from: number; was: { recipe: Parts | null; classes: boolean }; part?: string[] }

// The recipe marked up this way in a page, as its JSON-LD would have it: the
// first of them that says most.
export function markedRecipe(html: string): JsonLdNode | null {
  const recipes: Parts[] = []
  let recipe: Parts | null = null // the one we're in; not in something else in it, whose name is its own
  let classes = false // whether that's a microformat
  let reading = false // a part of it, whole, whatever is in it
  const open: Element[] = []
  const openTags = new Map<string, number>()

  const close = (tag: string, at: number) => {
    if (!openTags.get(tag)) return // one too many
    for (let element; element?.tag !== tag;) {
      element = open.pop()!
      openTags.set(element.tag, openTags.get(element.tag)! - 1)
      ;({ recipe, classes } = element.was)
      if (!element.part) continue
      element.part.push(html.slice(element.from, at))
      reading = false
    }
  }

  read(html, {
    open(tag, attributes, at, from) {
      if ((tag === 'li' || tag === 'p') && open.at(-1)?.tag === tag) close(tag, at) // the last one needn't be

      const wordsOf = (name: string) => (attributes.get(name) ?? '').toLowerCase().split(/\s+/)
      const element: Element = { tag, from, was: { recipe, classes } }
      const part = wordsOf('itemprop').map((word) => ITEMPROPS[word]).find(Boolean)
        ?? (classes ? wordsOf('class').map((word) => CLASSES[word]).find(Boolean) : undefined)
      const its = part === 'name' ? recipe : recipe ?? recipes.at(-1)
      if (part && its && !reading) {
        const values = (its[part] ??= [])
        const value = attributes.get('content') ?? attributes.get('datetime')
        if (value?.trim()) values.push(value)
        else if (!EMPTY.has(tag)) {
          // Where only its name is marked, the amount is next to it.
          const row = part === 'recipeIngredient' && IN_A_ROW.has(tag) ? open.slice(-5).findLast((one) => one.tag === 'li' || one.tag === 'tr') : undefined
          ;(row ?? element).part = values
          reading = true
        }
      }

      const microformat = wordsOf('class').some((word) => word === 'hrecipe' || word === 'h-recipe')
      if (microformat || /[/#]Recipe\/?\s*$/i.test(attributes.get('itemtype') ?? '')) {
        recipes.push(recipe = {})
        classes = microformat
      } else if (attributes.has('itemscope')) recipe = null

      if (EMPTY.has(tag)) return
      open.push(element)
      openTags.set(tag, (openTags.get(tag) ?? 0) + 1)
    },
    text() {},
    close,
  })
  return recipes.reduce<Parts | null>((best, one) => (best && told(best) >= told(one) ? best : one), null)
}
