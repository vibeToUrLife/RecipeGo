'use client'
import { useEffect, type RefObject } from 'react'
import type { LibraryRecipe } from '@/lib/db-types'

// The dishes on the welcome animation's table (components/splash.tsx) are their
// own: some of the photos in the list of recipes they last looked at, in small
// copies kept on this phone, as the animation starts before there's time to fetch
// any. The plates left over have drawings on (components/splash-dishes.tsx).
export const DISHES_KEY = 'recipego:dishes'
const DISHES_STYLE = 'splash-dishes'
const PLATES = 8
const LAID_MS = 300 // at the latest
// A photo's path, for knowing it again, and its copy.
type Dish = [path: string, copy: string]

// Run where the animation is in the page, ahead of the table, so it's never seen
// without them: puts the photos on its plates, those a phone has room to show
// first. They go in a stylesheet in the page's head, which leaves the page itself
// as React expects it. The service worker, which starts the animation before the
// page is there, takes this along with the rest of it (public/sw.js).
//
// Some browsers read them at once. An iPhone's takes a moment: the plates would be
// seen empty, first as the service worker starts the animation, and again as the
// page takes it over. So there nothing's drawn till they have been (data-laying,
// globals.css), and there's still what was on the screen before. A page opened by
// itself is let be: it may be going by what's drawn as it starts (the plan goes to
// today's meals, a recipe's boxes are made as high as their text).
export const DISHES_SCRIPT = `(function(){try{var html=document.documentElement;if(html.hasAttribute('data-welcomed'))return;var dishes=JSON.parse(localStorage.getItem(${JSON.stringify(DISHES_KEY)})),css='',photos=[];[1,5,8,4,2,6,3,7].forEach(function(plate,i){var copy=dishes[i]&&dishes[i][1];if(!/^data:image\\/jpeg;base64,[\\w+\\/=]+$/.test(copy))return;css+='.splash-dish:nth-child('+plate+') .splash-plate::after{content:"";background-image:url('+copy+')}';var photo=new Image;photo.src=copy;photos.push(photo)});if(!css)return;var style=document.createElement('style');style.id=${JSON.stringify(DISHES_STYLE)};style.textContent=css;document.head.appendChild(style);if(window.__recipegoSplashSkip===undefined&&!document.querySelector('.splash--held'))return;Promise.resolve().then(function(){if(photos.every(function(photo){return photo.complete}))return;var laid=function(){html.removeAttribute('data-laying')};html.setAttribute('data-laying','');setTimeout(laid,${LAID_MS});Promise.all(photos.map(function(photo){return photo.decode()})).then(laid,laid)})}catch(e){}})()`

// Once the animation has gone.
export const clearTable = () => document.getElementById(DISHES_STYLE)?.remove()

// On signing out too: whoever opens the app here next may be someone else.
export function forgetDishes() {
  try {
    localStorage.removeItem(DISHES_KEY)
  } catch {
    // Storage blocked: none were kept.
  }
}

function keptDishes(): Dish[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(DISHES_KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter((dish) => Array.isArray(dish) && typeof dish[0] === 'string') : []
  } catch {
    return []
  }
}

// Square, as the plates are round, and as sharp as a plate on a phone needs.
const SIDE = 400
const QUALITY = 0.72

// The photo cut to its middle, as it is on its card. What's drawn outside the
// canvas is lost.
function copied(photo: HTMLImageElement, canvas: HTMLCanvasElement): string {
  canvas.width = canvas.height = SIDE
  const scale = SIDE / Math.min(photo.naturalWidth, photo.naturalHeight)
  const width = photo.naturalWidth * scale
  const height = photo.naturalHeight * scale
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff' // under one that's see-through in places
  context.fillRect(0, 0, SIDE, SIDE)
  context.drawImage(photo, (SIDE - width) / 2, (SIDE - height) / 2, width, height)
  return canvas.toDataURL('image/jpeg', QUALITY)
}

function shuffled<T>(things: T[]): T[] {
  const all = [...things]
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[all[i], all[j]] = [all[j], all[i]]
  }
  return all
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 30))

// Those kept of a list that they're still in stay, but for two, which make way for
// others of its photos that have come, so the table changes from one time to the
// next. Copied one at a time, for the page to answer a finger in between.
async function keepDishes(list: HTMLElement, paths: string[], over: () => boolean) {
  const before = keptDishes()
  const kept = before.filter(([path]) => paths.includes(path))
  const come = [...list.querySelectorAll<HTMLImageElement>('img[data-path]')]
    .filter((photo) => photo.complete && photo.naturalWidth > 0 && !kept.some(([path]) => path === photo.dataset.path))
  const canvas = document.createElement('canvas')
  const copies: Dish[] = []
  for (const photo of shuffled(come).slice(0, Math.max(2, PLATES - kept.length))) {
    await pause()
    if (over()) return
    copies.push([photo.dataset.path!, copied(photo, canvas)])
  }
  canvas.width = canvas.height = 0 // an iPhone has only so much room for these
  if (!copies.length && kept.length === before.length) return
  localStorage.setItem(DISHES_KEY, JSON.stringify(shuffled([...copies, ...shuffled(kept).slice(0, PLATES - copies.length)])))
}

// For the list of recipes they're looking at: its dishes are kept for the next time
// the app is opened, in place of the last list's. Shortly after it's there, and
// once more with what has come of its photos since. Where there's no room for them
// on the phone, none are, rather than ones of recipes that may have gone.
export function useKeepDishes(list: RefObject<HTMLElement | null>, recipes: LibraryRecipe[]) {
  const which = JSON.stringify(recipes.flatMap((recipe) => recipe.image_path ?? []))
  useEffect(() => {
    const paths: string[] = JSON.parse(which)
    if (!paths.length) {
      forgetDishes()
      return
    }
    let over = false
    const timers = [2000, 9000].map((ms) => setTimeout(() => {
      if (list.current) keepDishes(list.current, paths, () => over).catch(forgetDishes)
    }, ms))
    return () => {
      over = true
      timers.forEach(clearTimeout)
    }
  }, [list, which])
}
