import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SPLASH_STARTED_KEY, WELCOMED_KEY, WELCOMED_SCRIPT } from '@/lib/welcome'

const run = () => new Function(WELCOMED_SCRIPT)()

afterEach(() => {
  sessionStorage.clear()
  document.documentElement.removeAttribute('data-welcomed')
  document.documentElement.style.removeProperty('--splash-skip')
  delete window.__recipegoSplashSkip
  vi.restoreAllMocks()
})

describe('the script run before the page paints', () => {
  it('notes when the first frame is drawn, for the animation to time itself from', () => {
    let drawn: FrameRequestCallback | undefined
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { drawn = cb; return 1 })
    delete window.__recipegoSplashAt
    run()
    expect(window.__recipegoSplashAt).toBeUndefined()
    drawn!(0)
    expect(window.__recipegoSplashAt).toBeTypeOf('number')
    vi.unstubAllGlobals()
  })

  it('marks <html> for a session that has seen the welcome animation', () => {
    sessionStorage.setItem(WELCOMED_KEY, '1')
    run()
    expect(document.documentElement.hasAttribute('data-welcomed')).toBe(true)
  })

  it('leaves it be on opening the app', () => {
    run()
    expect(document.documentElement.hasAttribute('data-welcomed')).toBe(false)
  })

  it('carries on an animation the service worker began, from where it had got', () => {
    sessionStorage.setItem(SPLASH_STARTED_KEY, String(Date.now() - 700))
    run()
    expect(window.__recipegoSplashSkip).toBeGreaterThanOrEqual(700)
    expect(window.__recipegoSplashSkip).toBeLessThan(800)
    expect(document.documentElement.style.getPropertyValue('--splash-skip')).toBe(`${window.__recipegoSplashSkip}ms`)
    // Once: a page loaded after this one starts its own.
    expect(sessionStorage.getItem(SPLASH_STARTED_KEY)).toBeNull()
  })

  it('takes no note that isn’t this opening’s, too old or not yet come', () => {
    for (const started of [Date.now() - 60_000, Date.now() + 5_000, Number.NaN]) {
      sessionStorage.setItem(SPLASH_STARTED_KEY, String(started))
      run()
      expect(window.__recipegoSplashSkip).toBeUndefined()
      expect(document.documentElement.style.getPropertyValue('--splash-skip')).toBe('')
      expect(sessionStorage.getItem(SPLASH_STARTED_KEY)).toBeNull()
    }
  })

  it('shrugs off storage being blocked (the animation just plays)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(run).not.toThrow()
    expect(document.documentElement.hasAttribute('data-welcomed')).toBe(false)
  })
})

describe('the welcome animation’s stylesheet', () => {
  const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
  const PARTS = ['splash-turn', 'splash-dish', 'splash-plate', 'splash-egg', 'splash-yolk', 'splash-name', 'splash-tagline']

  it('hides it by itself at the end, so it can never stay up without JavaScript', () => {
    expect(css).toMatch(/\.splash \{[^}]*animation: splash-out [^;]*forwards;/)
    expect(css).toMatch(/@keyframes splash-out \{ to \{[^}]*visibility: hidden;/)
  })

  it('never shows it in a session that has seen it', () => {
    expect(css).toMatch(/html\[data-welcomed\] \.splash \{ display: none; \}/)
  })

  // The page's colour is the <body>'s, which isn't there then.
  it('leaves the screen in the page’s colour while the photos for it are read', () => {
    expect(css).toMatch(/html\[data-laying\] body \{ display: none; \}/)
    expect(css).toMatch(/html\[data-laying\] \{ background: var\(--background\); \}/)
  })

  it('starts each part of the opening as far on as the service worker had got, but not its own hiding', () => {
    for (const part of PARTS) {
      const rule = new RegExp(`(?:^|\\n)\\.${part} \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
      const delays = /animation-delay: ([^;]*);/.exec(rule)?.[1] ?? ''
      expect(delays, part).not.toBe('')
      for (const delay of delays.split(/,(?![^(]*\))/)) expect(delay, part).toMatch(/- var\(--splash-skip, 0ms\)\)$/)
    }
    expect(css).not.toMatch(/\.splash \{[^}]*--splash-skip/)
  })

  it('moves nothing in it for those who’ve asked for less movement', () => {
    const still = /\n((?:  \.splash[^\n]*,\n)+  \.splash[\w-]*) \{ animation: none; \}/.exec(css)![1].split(',\n').map((rule) => rule.trim())
    expect(still).toEqual(expect.arrayContaining(PARTS.map((part) => `.${part}`)))
    // Nor as it leaves, but for its fading.
    const leaving = [...css.matchAll(/\n(\.splash--leaving \.[\w-]+) \{ animation/g)].map(([, rule]) => rule)
    expect(leaving).not.toHaveLength(0)
    expect(still).toEqual(expect.arrayContaining(leaving))
  })

  // What turns with the table, or comes in with it, has to be turned back as fast,
  // or the dishes would be lying on their sides.
  it('keeps the dishes upright as the table turns', () => {
    const timing = (part: string) => /animation:([^;]*);/.exec(new RegExp(`\\n\\.${part} \\{([^}]*)\\}`).exec(css)![1])![1]
      .split(/,(?![^(]*\))/).map((one) => one.trim().split(/ ([^]*)/).slice(0, 2)).filter(([name]) => name !== 'splash-show')
    expect(timing('splash-turn').map(([, rest]) => rest)).toEqual(timing('splash-plate').map(([, rest]) => rest))
    const turned = (name: string) => Number(new RegExp(`@keyframes ${name} \\{[^}]*rotate(?:\\(|: )(-?\\d+)deg`).exec(css)![1])
    expect(turned('splash-turn-in') + turned('splash-upright-in')).toBe(0)
    expect(turned('splash-turn') + turned('splash-upright')).toBe(0)
  })
})
