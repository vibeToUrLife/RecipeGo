// A page's JSON-LD: what it tells search engines, a recipe among it. Any of it
// may be missing or something else than it should be, so all there is to go by
// is what a value turns out to be.
export type JsonLdNode = Record<string, unknown>

export function isNode(value: unknown): value is JsonLdNode {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The recipe a page is about, wherever in its blocks it's put. Others may be
// named next to it ("you may also like"), and the same one twice, once for its
// rating only, so it's the first that says most.
export function findRecipe(blocks: string[]): JsonLdNode | null {
  let found: JsonLdNode | null = null
  const everything: unknown[] = blocks.map(parse)
  for (const value of everything) {
    if (isNode(value) && isRecipe(value) && (!found || told(value) > told(found))) found = value
    if (typeof value !== 'object' || value === null) continue
    for (const inner of Object.values(value)) {
      if (typeof inner === 'object' && inner !== null) everything.push(inner)
    }
  }
  return found
}

// 'Recipe', as such, with its address before it, or in a list with others.
const isRecipe = (node: JsonLdNode) => [node['@type']].flat().some((type) => typeof type === 'string' && /(?:^|[/:#])Recipe$/.test(type))

export const ingredientsIn = (node: JsonLdNode) => node.recipeIngredient ?? node.ingredients // its name till 2016

export function told(node: JsonLdNode): number {
  return [ingredientsIn(node), node.recipeInstructions].filter((v) => (Array.isArray(v) ? v.length > 0 : v)).length
}

function parse(block: string): unknown {
  // Without what some sites wrap it in: comments, <![CDATA[ ]]>, a semicolon.
  const bare = block.replace(/\]\]>[^\]}]*$/, '')
  const json = bare.slice(bare.search(/(?<!<!|CDATA)[[{]/), Math.max(bare.lastIndexOf(']'), bare.lastIndexOf('}')) + 1)
  for (const attempt of [() => json, () => mend(json), () => mend(json.replaceAll('&quot;', '"'))]) {
    try {
      return JSON.parse(attempt())
    } catch {}
  }
  return null
}

// JSON with the mistakes sites make: a line break in the middle of a text, a
// \' in it, a comma after the last of a list.
function mend(json: string): string {
  const out: string[] = []
  let inText = false
  let comma = -1 // where in `out` a comma is that nothing has followed yet
  for (let i = 0; i < json.length; i++) {
    const c = json[i]
    if (inText) {
      if (c === '\\') {
        const next = json[++i] ?? ''
        out.push('"\\/bfnrtu'.includes(next) ? c + next : next)
      } else {
        out.push(c < ' ' ? JSON.stringify(c).slice(1, -1) : c)
        if (c === '"') inText = false
      }
    } else if (c.trim()) {
      if ((c === ']' || c === '}') && comma >= 0) out[comma] = ''
      comma = c === ',' ? out.length : -1
      inText = c === '"'
      out.push(c)
    }
  }
  return out.join('')
}
