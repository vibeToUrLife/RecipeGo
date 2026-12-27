'use client'
import { useSyncExternalStore } from 'react'

// Where someone has got to in cooking a recipe: the step, and the ingredients
// ticked off. A phone drops a page it hasn't shown for a while, and Back is
// easily pressed with full hands, so it's kept in this tab for the evening and
// cook mode carries on from it.
export interface CookingPlace {
  recipeId: string
  step: number
  ticked: string[]
  at: number
}

const KEY = 'recipego:cooking'
const KEPT_MS = 12 * 60 * 60_000

let place: CookingPlace | null | undefined
const listeners = new Set<() => void>()

function current(): CookingPlace | null {
  if (place === undefined) {
    try {
      place = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as CookingPlace | null
    } catch {
      place = null
    }
  }
  return place
}

function set(next: CookingPlace | null) {
  place = next
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage blocked: it lasts as long as the page does.
  }
  listeners.forEach((l) => l())
}

export function keepCookingPlace(recipeId: string, step: number, ticked: string[]) {
  set({ recipeId, step, ticked, at: Date.now() })
}

export function forgetCookingPlace() {
  set(null)
}

// Tests start from a page just opened.
export function reloadCookingPlace() {
  place = undefined
}

// The place kept for this recipe; null to start from the beginning, as it also
// is on the server and for the render that takes over from it.
export function useCookingPlace(recipeId: string): CookingPlace | null {
  const kept = useSyncExternalStore(
    (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
    current,
    () => null,
  )
  return kept?.recipeId === recipeId && kept.at > openedAt() - KEPT_MS ? kept : null
}

// When this page was loaded: how old a place is counts from then, not from each
// render.
let opened = 0
const openedAt = () => (opened ||= Date.now())
