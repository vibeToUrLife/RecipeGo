import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAGE_COLOURS } from '@/lib/page-colours'

// Small text needs a contrast of 4.5 with what's behind it (WCAG 2, AA): with
// less it can't be read in the sun, on a dimmed phone, or with weaker eyes. For a
// shape, or large letters, 3 is enough.
const ENOUGH = 4.5
const FOR_A_SHAPE = 3

type Rgb = number[]
// A colour, and how much of it there is: the rest is what's under it.
type Ink = { rgb: Rgb; share: number }

const file = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const css = file('src/app/globals.css')

const settings = (selector: string) =>
  [...css.split(`\n${selector} {`)[1].split('\n}')[0].matchAll(/--([\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value] as const)

function read(value: string): Ink {
  const hex = value.match(/^#([\da-f]{6})$/)?.[1] ?? value.match(/^#([\da-f]{3})$/)?.[1].replace(/./g, '$&$&')
  if (hex) return { rgb: hex.match(/../g)!.map((part) => parseInt(part, 16) / 255), share: 1 }
  const rgb = value.match(/^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)(%?)\)$/)
  if (rgb) return { rgb: rgb.slice(1, 4).map((part) => Number(part) / 255), share: Number(rgb[4]) / (rgb[5] ? 100 : 1) }
  const oklch = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)
  if (oklch) return { rgb: toRgb(Number(oklch[1]), Number(oklch[2]), Number(oklch[3])), share: 1 }
  throw new Error(`“${value}” isn’t a colour`)
}

// The colours of a theme, those that point at another one included. What the dark
// one doesn't set is as in the light.
function theme(selector: string): (name: string) => Ink {
  const set = new Map([...settings(':root'), ...settings(selector)])
  return function colour(name): Ink {
    const value = set.get(name)
    if (value === undefined) throw new Error(`${selector} has no --${name}`)
    const other = value.match(/^var\(--([\w-]+)\)$/)
    return other ? colour(other[1]) : read(value)
  }
}

// As a screen shows it: red, green and blue, each from 0 to 1.
function toRgb(lightness: number, chroma: number, hue: number): Rgb {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const b = chroma * Math.sin((hue * Math.PI) / 180)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((light) => {
    const inRange = Math.min(1, Math.max(0, light))
    return inRange <= 0.0031308 ? 12.92 * inRange : 1.055 * inRange ** (1 / 2.4) - 0.055
  })
}

// What's seen of colours laid one on another, the last of them at the bottom.
const seen = (...inks: Ink[]): Rgb =>
  inks.reduceRight<Rgb>((under, { rgb, share }) => rgb.map((part, i) => part * share + under[i] * (1 - share)), [1, 1, 1])
const some = ({ rgb, share }: Ink, of: number): Ink => ({ rgb, share: share * of })

function contrast(one: Rgb, other: Rgb): number {
  const [light, dark] = [one, other]
    .map((colour) => colour.map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)))
    .map(([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue)
    .sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}
// Of what's written on those, with them.
const legible = (ink: Ink, ...behind: Ink[]) => contrast(seen(ink, ...behind), seen(...behind))

it('measures as WCAG does', () => {
  expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21)
  expect(contrast(toRgb(1, 0, 0), toRgb(0, 0, 0))).toBeCloseTo(21)
  // #b5532a with white on it.
  expect(contrast(toRgb(0.559, 0.139, 41.75), [1, 1, 1])).toBeCloseTo(4.96, 1)
  expect(seen(read('rgb(0 0 0 / 50%)'), read('#fff'))).toEqual([0.5, 0.5, 0.5])
  expect(read('#0af')).toEqual(read('#00aaff'))
})

it('has the page’s colour written down right where the stylesheet isn’t there to ask', () => {
  for (const [selector, page] of [[':root', PAGE_COLOURS.light], ['.dark', PAGE_COLOURS.dark]] as const) {
    expect(theme(selector)('background')).toEqual(read(page))
    expect(file('public/sw.js')).toContain(`--page: ${page};`)
  }
})

describe.each([['light', ':root'], ['dark', '.dark']])('in the %s theme', (_, selector) => {
  const colour = theme(selector)
  // What a page is made of, and what can lie on it.
  const surfaces = { 'the page': 'background', 'a card': 'card', 'a pop-up': 'popover', 'the bar at the foot': 'bar' }

  it.each(Object.entries(surfaces))('can be read on %s', (_where, surface) => {
    for (const text of ['foreground', 'muted-foreground', 'primary', 'destructive'])
      expect(legible(colour(text), colour(surface)), text).toBeGreaterThanOrEqual(ENOUGH)
  })

  it.each(Object.entries(surfaces))('a button or a field can be read on %s, and a row set back', (_where, surface) => {
    for (const fill of ['secondary', 'muted']) for (const text of ['secondary-foreground', 'muted-foreground'])
      expect(legible(colour(text), colour(fill), colour(surface)), `${text} on ${fill}`).toBeGreaterThanOrEqual(ENOUGH)
    // While it's pressed, or under the mouse.
    expect(legible(colour('accent-foreground'), colour('accent'), colour(surface))).toBeGreaterThanOrEqual(ENOUGH)
  })

  it('what’s on can be read, and told from what’s off', () => {
    expect(legible(colour('primary-foreground'), colour('primary'))).toBeGreaterThanOrEqual(ENOUGH)
    for (const surface of ['background', 'card', 'popover'])
      expect(contrast(seen(colour('primary'), colour(surface)), seen(colour('secondary'), colour(surface)))).toBeGreaterThanOrEqual(FOR_A_SHAPE)
  })

  // ui/button.tsx, destructive: that much red, and that much under the mouse.
  it.each(['background', 'card', 'popover'])('what deletes, and what’s wrong, can be read on its red on %s', (surface) => {
    const red = file('src/components/ui/button.tsx').split('destructive:')[1].split('\n')[1]
    const shares = [...red.matchAll(/(\S*)bg-destructive\/(\d+)/g)].filter(([, when]) => when.includes('dark:') === (selector === '.dark')).map(([, , share]) => Number(share) / 100)
    expect(shares).toHaveLength(2)
    for (const share of shares)
      expect(legible(colour('destructive'), some(colour('destructive'), share), colour(surface)), `${share}`).toBeGreaterThanOrEqual(ENOUGH)
  })

  // components/planned-meal.tsx and ui/checkbox.tsx.
  it('a dish that’s been eaten can be read, set back as it is, and the ring of a box to tick be seen', () => {
    expect(file('src/components/planned-meal.tsx')).toContain("'bg-card/50'")
    expect(legible(colour('muted-foreground'), some(colour('card'), 0.5), colour('background'))).toBeGreaterThanOrEqual(ENOUGH)
    const ring = Number(file('src/components/ui/checkbox.tsx').match(/border-foreground\/(\d+)/)![1]) / 100
    for (const surface of ['card', 'popover']) expect(legible(some(colour('foreground'), ring), colour(surface))).toBeGreaterThanOrEqual(FOR_A_SHAPE)
  })
})

// A photo can be any colour: white is the hardest for what's written on it.
describe('on the whitest photo', () => {
  const white = read('#fff')
  const utility = (name: string) => css.split(`@utility ${name} {`)[1].split('\n}')[0]

  it('a dish’s name can be read, and the smaller words with it', () => {
    // Where the letters end at the top the shade is at its weakest under them.
    const [, atTheTop] = [...utility('on-photo').matchAll(/rgb\(0 0 0 \/ [\d.]+\)/g)].map(([shade]) => read(shade))
    expect(legible(white, atTheTop, white)).toBeGreaterThanOrEqual(ENOUGH)
    expect(legible(some(white, 0.9), atTheTop, white)).toBeGreaterThanOrEqual(ENOUGH)
  })

  it('what’s on a round button can be made out', () => {
    const made = (name: string) => read(utility(name).match(/background-color: (rgb\([^)]+\))/)![1])
    expect(legible(white, made('glass'), white)).toBeGreaterThanOrEqual(FOR_A_SHAPE)
    // This one's only ever on the shade.
    const [atTheFoot, atTheTop] = [...utility('on-photo').matchAll(/rgb\(0 0 0 \/ [\d.]+\)/g)].map(([shade]) => read(shade))
    for (const shade of [atTheFoot, atTheTop]) expect(legible(white, made('glass-light'), shade, white)).toBeGreaterThanOrEqual(FOR_A_SHAPE)
  })
})
