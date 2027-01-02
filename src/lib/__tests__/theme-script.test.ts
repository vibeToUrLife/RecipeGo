import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { THEME_SCRIPT } from '@/lib/theme-script'

const html = document.documentElement
const phoneIs = (dark: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: dark }))
// What the page looks like once a script has run: the theme's class, and what the
// browser draws of its own in it (scroll bars, fields).
function after(script: string) {
  html.className = 'inter_v'
  html.removeAttribute('style')
  new Function(script)()
  return { theme: html.className.replace('inter_v', '').trim(), scheme: html.style.colorScheme }
}
const DARK = { theme: 'dark', scheme: 'dark' }
const LIGHT = { theme: 'light', scheme: 'light' }

afterEach(() => {
  localStorage.clear()
  html.className = ''
  html.removeAttribute('style')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the theme, set before anything’s drawn', () => {
  it('is the phone’s own, until they choose one', () => {
    for (const chosen of [null, 'system']) {
      if (chosen) localStorage.setItem('theme', chosen)
      phoneIs(true)
      expect(after(THEME_SCRIPT)).toEqual(DARK)
      phoneIs(false)
      expect(after(THEME_SCRIPT)).toEqual(LIGHT)
    }
  })

  it('is the one they chose, whatever the phone’s is', () => {
    phoneIs(false)
    localStorage.setItem('theme', 'dark')
    expect(after(THEME_SCRIPT)).toEqual(DARK)
    phoneIs(true)
    localStorage.setItem('theme', 'light')
    expect(after(THEME_SCRIPT)).toEqual(LIGHT)
  })

  it('is left to the page’s own script where storage can’t be read', () => {
    phoneIs(true)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(() => after(THEME_SCRIPT)).not.toThrow()
  })

  // The service worker's copy of the welcome animation comes first, and the page
  // takes over from it in the same colours.
  it('is the same in the copy of the welcome animation', () => {
    const copy = /const WELCOME_SCRIPT = `([^`]*)`/.exec(readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8'))![1]
    for (const chosen of ['dark', 'light', 'system', null, 'sepia']) {
      for (const dark of [true, false]) {
        localStorage.clear()
        if (chosen) localStorage.setItem('theme', chosen)
        phoneIs(dark)
        expect(after(THEME_SCRIPT), `${chosen}, phone ${dark ? 'dark' : 'light'}`).toEqual(after(copy))
      }
    }
  })
})
