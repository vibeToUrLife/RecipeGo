import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Small text needs a contrast of 4.5 with what's behind it (WCAG 2, AA): with
// less it can't be read in the sun, on a dimmed phone, or with weaker eyes.
const ENOUGH = 4.5

type Rgb = number[]

const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')

// The colours a theme sets, those that point at another one included.
function theme(selector: string): (name: string) => Rgb {
  const block = css.split(`\n${selector} {`)[1].split('\n}')[0]
  const set = new Map([...block.matchAll(/--([\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value]))
  return function colour(name): Rgb {
    const value = set.get(name) ?? ''
    const other = value.match(/^var\(--([\w-]+)\)$/)
    if (other) return colour(other[1])
    const oklch = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)
    if (!oklch) throw new Error(`${selector} --${name} is “${value}”`)
    return toRgb(Number(oklch[1]), Number(oklch[2]), Number(oklch[3]))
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

// A colour let through by so much, as with bg-destructive/10.
const tint = (colour: Rgb, share: number, under: Rgb): Rgb => colour.map((part, i) => part * share + under[i] * (1 - share))

function contrast(one: Rgb, other: Rgb): number {
  const [light, dark] = [one, other]
    .map((colour) => colour.map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)))
    .map(([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue)
    .sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

it('measures as WCAG does', () => {
  expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21)
  expect(contrast(toRgb(1, 0, 0), toRgb(0, 0, 0))).toBeCloseTo(21)
  // #b5532a, the primary, with white on it.
  expect(contrast(toRgb(0.559, 0.139, 41.75), [1, 1, 1])).toBeCloseTo(4.96, 1)
})

describe.each([['light', ':root'], ['dark', '.dark']])('in the %s theme', (_, selector) => {
  const colour = theme(selector)

  it.each([
    ['foreground', 'background'], ['foreground', 'card'], ['foreground', 'popover'], ['foreground', 'muted'],
    ['muted-foreground', 'background'], ['muted-foreground', 'card'], ['muted-foreground', 'popover'], ['muted-foreground', 'muted'],
    ['primary', 'background'], ['primary', 'card'], ['primary', 'popover'],
    ['destructive', 'background'], ['destructive', 'card'], ['destructive', 'popover'],
    ['card-foreground', 'card'], ['popover-foreground', 'popover'],
    ['primary-foreground', 'primary'], ['secondary-foreground', 'secondary'], ['accent-foreground', 'accent'],
    ['primary-foreground', 'banner-from'], ['primary-foreground', 'banner-to'],
  ])('%s can be read on %s', (text, behind) => {
    expect(contrast(colour(text), colour(behind))).toBeGreaterThanOrEqual(ENOUGH)
  })

  // The tab they're on, in a phone's bar of pages. For a shape, 3 is enough.
  it('the icon of the page they’re on can be seen on its pill', () => {
    expect(contrast(colour('primary'), tint(colour('primary'), 0.12, colour('card')))).toBeGreaterThanOrEqual(3)
  })

  it.each(['background', 'card', 'popover'])('an error can be read in its box on %s', (behind) => {
    expect(contrast(colour('destructive'), tint(colour('destructive'), 0.1, colour(behind)))).toBeGreaterThanOrEqual(ENOUGH)
  })
})
