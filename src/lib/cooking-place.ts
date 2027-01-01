'use client'
import { useState, useSyncExternalStore } from 'react'

// Where someone has got to in cooking a recipe: the step, and the ingredients
// ticked off. A phone drops a page it hasn't shown for a while, and Back is
// easily pressed with full hands, so it's kept in this tab for the evening and
// cook mode carries on from it. Each recipe has its own: the soup is often on
// while the chicken is in the oven.
export interface CookingPlace {
  step: number
  ticked: string[]
  at: number
}

const KEY = 'recipego:cooking-places'
const KEPT_MS = 12 * 60 * 60_000

let places: Record<string, CookingPlace> | undefined
const listeners = new Set<() => void>()

function current(): Record<string, CookingPlace> {
  if (places === undefined) {
    try {
      places = (JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {}) as Record<string, CookingPlace>
    } catch {
      places = {}
    }
  }
  return places
}

// Those of another day go as they're written.
function set(next: Record<string, CookingPlace>) {
  places = Object.fromEntries(Object.entries(next).filter(([, place]) => place.at > Date.now() - KEPT_MS))
  try {
    if (Object.keys(places).length) sessionStorage.setItem(KEY, JSON.stringify(places))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage blocked: it lasts as long as the page does.
  }
  listeners.forEach((l) => l())
}

export function keepCookingPlace(recipeId: string, step: number, ticked: string[]) {
  set({ ...current(), [recipeId]: { step, ticked, at: Date.now() } })
}

export function forgetCookingPlace(recipeId: string) {
  const { [recipeId]: _done, ...others } = current()
  set(others)
}

// The recipe whose cooking was last started from another page of the app, in this
// tab: that page is the one before, and leaving the cooking goes back to it. Kept
// here too, as the phone may have dropped the page and loaded it afresh since.
const STARTED = 'recipego:cooking-started'
let started: string | null | undefined

export function startedCooking(recipeId: string | null) {
  started = recipeId
  try {
    if (recipeId) sessionStorage.setItem(STARTED, recipeId)
    else sessionStorage.removeItem(STARTED)
  } catch {
    // Storage blocked: as above.
  }
}

export function wasStartedHere(recipeId: string): boolean {
  if (started === undefined) {
    try {
      started = sessionStorage.getItem(STARTED)
    } catch {
      started = null
    }
  }
  return started === recipeId
}

// Tests start from a page just opened.
export function reloadCookingPlace() {
  places = undefined
  started = undefined
}

// The place kept for this recipe; null to start from the beginning, as it also
// is on the server and for the render that takes over from it. How old it is
// counts from when cook mode was opened, not from each render: an app left open
// for days is on the same page all along.
export function useCookingPlace(recipeId: string): CookingPlace | null {
  const [openedAt] = useState(() => Date.now())
  const kept = useSyncExternalStore(
    (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
    () => current()[recipeId] ?? null,
    () => null,
  )
  return kept && kept.at > openedAt - KEPT_MS ? kept : null
}
