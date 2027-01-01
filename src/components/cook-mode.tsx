'use client'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { X, ChevronLeft, ChevronRight, ListChecks, Lightbulb, LightbulbOff, CircleCheck } from 'lucide-react'
import type { RecipeWithChildren } from '@/lib/db-types'
import type { IngredientInput } from '@/lib/types'
import { scaleIngredients } from '@/lib/scaling'
import { shownIngredient } from '@/lib/recipe/ingredient-text'
import { publicImageUrl } from '@/lib/image-url'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { setPlanEntryEatenAction } from '@/app/plan/actions'
import { askUsedUp, mealTicked } from '@/components/used-up'
import { attempt } from '@/lib/attempt'
import { forgetCookingPlace, keepCookingPlace, startedCooking, useCookingPlace, wasStartedHere } from '@/lib/cooking-place'
import { mealAt, type MealSlot } from '@/lib/plan/week'
import { useRequest } from '@/lib/use-request'
import { useT } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

// Done comes up under the finger that just pressed Next, and either of them under
// one that pressed Start cooking again, as the page took a moment: for this long
// that isn't taken for a press of their own.
const SETTLE_MS = 600
const settled = (since: number) => performance.now() - since >= SETTLE_MS
// How long what's said of the ✓, and its Undo, has the screen to itself.
const SAID_MS = 5000
// The buttons at the foot, deliberately oversized, on a laptop in the kitchen too:
// these get tapped with a knuckle. With big letters on a narrow phone their
// pictures give way.
const FOOT = 'h-12 text-base mouse:h-12 mouse:text-base @max-[17rem]:px-3 @max-[17rem]:[&_svg]:hidden'

// A meal on the plan that this may be the cooking of.
export interface MealToCook { id: string; room_id: string | null; meal_slot: MealSlot }

// Hands-on cooking screen: one step at a time in large type, a tickable
// ingredient list, and the screen held awake. A view over the recipe: where it
// has got to is kept in this tab, and all it changes is the plan, where the meal
// gets its ✓ once it's done.
export function CookMode({ recipe, servings, meals = [] }: {
  recipe: RecipeWithChildren
  servings: number
  // The one it was started from, or what there is of it on today's plan.
  meals?: MealToCook[]
}) {
  const t = useT()
  const router = useRouter()
  const [, startTick] = useRequest()
  const leaving = useRef(false)
  const [finished, setFinished] = useState(false)
  // Lunch that's done after two is still lunch.
  const [mealTime] = useState(() => mealAt(new Date().getHours()))
  const place = useCookingPlace(recipe.id)
  const [panelOpen, setPanelOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const panelButton = useRef<HTMLButtonElement>(null)
  const cameUp = useRef(-Infinity), reachedLast = useRef(-Infinity)
  useEffect(() => { cameUp.current = performance.now() }, [])

  const steps = recipe.steps
  const last = steps.length - 1
  // The recipe may have lost steps since. Once it's done its place is forgotten,
  // but the last step stays till the next page has come.
  const index = finished ? last : Math.max(0, Math.min(place?.step ?? 0, last))
  const checked: ReadonlySet<string> = new Set(place?.ticked)
  const base: IngredientInput[] = recipe.ingredients.map((i) => ({
    name: i.name, quantity: i.quantity, unit: i.unit, category: i.category,
  }))
  const scaled = scaleIngredients(base, recipe.servings, servings)

  function goTo(step: number) {
    if (step < 0 || step > last || step === index) return
    if (step === last) reachedLast.current = performance.now()
    keepCookingPlace(recipe.id, step, [...checked])
    // A long one was read to its end: the next starts from its beginning.
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const next = () => { if (settled(cameUp.current)) goTo(index + 1) }
  const prev = () => goTo(index - 1)

  // Back to where it was started: the plan, say. Opened on its own, it's on to the
  // recipe, in place of this page, so that Back from there doesn't start cooking.
  function exit() {
    if (leaving.current) return // tapped twice
    leaving.current = true
    const back = wasStartedHere(recipe.id) && window.history.length > 1
    startedCooking(null)
    if (back) router.back()
    else router.replace(`/recipes/${recipe.id}`)
  }
  // The sheet (below) may have gone without its page: the phone loaded this one
  // anew, or was turned on its side, or Forward was pressed. What leaving goes
  // back to is then still the cooking, and it goes on from there.
  useEffect(() => {
    const goOn = () => {
      if (leaving.current && window.location.pathname.endsWith('/cook')) window.history.back()
    }
    window.addEventListener('popstate', goOn)
    return () => window.removeEventListener('popstate', goOn)
  }, [])

  function finish() {
    if (leaving.current || !settled(cameUp.current) || !settled(reachedLast.current)) return
    const meal = meals.find((m) => m.meal_slot === mealTime) ?? meals[0]
    // Left with no network, the page would take with it what's said of that.
    if (meal && !navigator.onLine) return void toast.error(t('cookMode.tickOffline'))
    if (meal) tick(meal)
    setFinished(true)
    forgetCookingPlace(recipe.id)
    exit()
  }

  // Done: the meal gets its ✓ on the plan. It's on its way before the page is
  // left, and what came of it is said wherever they are by then. Once that has
  // been read, it's asked what's used up, as when the ✓ is tapped on the plan.
  function tick(meal: MealToCook, eaten = true) {
    mealTicked(meal.room_id, meal.id, eaten, SAID_MS)
    startTick(async () => {
      const done = await attempt(() => setPlanEntryEatenAction(meal.id, eaten), t(eaten ? 'cookMode.tickFailed' : 'common.errorRetry'))
      if (!done || !eaten) return
      toast.success(t('cookMode.ticked', { meal: t(`plan.${meal.meal_slot}`) }), {
        duration: SAID_MS,
        action: { label: t('common.undo'), onClick: () => tick(meal, false) },
      })
      mealTicked(meal.room_id, meal.id, true, SAID_MS)
      askUsedUp(meal.room_id, meal.id, done.used ?? [])
    })
  }

  const awake = useScreenWakeLock()

  // The sheet over the step is a page of its own to the phone's Back button,
  // which closes it rather than leaving the cooking. A keyboard and a screen
  // reader go into it, and back out to the button it was opened with.
  function openPanel() {
    window.history.pushState(null, '')
    setPanelOpen(true)
  }
  const closePanel = useCallback(() => window.history.back(), [])
  useEffect(() => {
    if (!panelOpen) return
    const button = panelButton.current
    panel.current?.focus()
    const close = () => setPanelOpen(false)
    window.addEventListener('popstate', close)
    return () => {
      window.removeEventListener('popstate', close)
      button?.focus()
    }
  }, [panelOpen])

  // Sticky hands, small screen: arrow keys move between steps, Escape backs out
  // (closing the ingredient sheet first if it's covering the step).
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(index + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev() }
    else if (e.key === 'Escape') { if (panelOpen) closePanel(); else exit() }
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  function toggleIngredient(key: string) {
    keepCookingPlace(recipe.id, index, checked.has(key) ? [...checked].filter((k) => k !== key) : [...checked, key])
  }

  // The checkbox is the focusable control; the text beside it is a second, much
  // bigger tap target for hands that are busy. They're wired together by id so
  // screen readers still announce which ingredient the box belongs to.
  const ingredientList = (
    <ul className="space-y-1">
      {scaled.map((ing, i) => {
        const key = String(i)
        const labelId = `cook-ing-${i}`
        const isOn = checked.has(key)
        const { name, amount } = shownIngredient({ ...ing, unit: ing.unit ?? '' }, t)
        return (
          <li key={key} className="flex items-center gap-3 rounded-md px-2 py-2.5 text-base hover:bg-muted">
            <Checkbox checked={isOn} onCheckedChange={() => toggleIngredient(key)} aria-labelledby={labelId} />
            <span
              id={labelId}
              onClick={() => toggleIngredient(key)}
              className={`min-w-0 flex-1 cursor-pointer wrap-anywhere select-none ${isOn ? 'text-muted-foreground line-through' : ''}`}
            >
              {amount && <span className="font-semibold">{amount}</span>}{amount && ' '}{name}
            </span>
          </li>
        )
      })}
    </ul>
  )

  if (steps.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-lg">{t('cookMode.noSteps')}</p>
        <Button onClick={exit}>{t('cookMode.exit')}</Button>
      </div>
    )
  }

  const step = steps[index]
  const stepImg = publicImageUrl(step.image_path)
  const progress = Math.round(((index + 1) / steps.length) * 100)

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="edge-to-edge sticky top-0 z-30 bg-background/88 backdrop-blur-lg">
        <div className="@container mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
          <Button variant="secondary" size="icon" onClick={exit} aria-label={t('cookMode.exit')}>
            <X className="size-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg/snug">{recipe.title}</h1>
            <p className="text-xs text-muted-foreground">
              {t('cookMode.stepOf', { n: index + 1, total: steps.length })} · {t('card.servingsCount', { n: servings })}
            </p>
          </div>
          <span
            title={awake ? t('cookMode.screenOn') : t('cookMode.screenOff')}
            className="hidden text-muted-foreground sm:block"
          >
            {awake ? <Lightbulb className="size-4" /> : <LightbulbOff className="size-4" />}
            <span className="sr-only">{awake ? t('cookMode.screenOn') : t('cookMode.screenOff')}</span>
          </span>
          <Button ref={panelButton} variant="secondary" size="sm" className="lg:hidden" onClick={openPanel}>
            <ListChecks className="size-4" /> <span className="@max-[18rem]:sr-only">{t('cookMode.ingredients')}</span>
          </Button>
        </div>
        <div className="mx-4 h-1.5 overflow-hidden rounded-full bg-secondary lg:mx-auto lg:max-w-[62rem]">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${progress}%` }}
            role="progressbar"
            aria-valuenow={index + 1}
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-label={t('cookMode.progressAria')}
          />
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* Desktop: the list stays alongside the step. */}
        <aside className="hidden lg:block">
          <h2 className="mb-1.5 px-2 text-lg">{t('detail.ingredients')}</h2>
          {ingredientList}
        </aside>

        <main className="flex flex-col">
          <div className="flex-1">
            <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground tabular-nums">
              {index + 1}
            </span>
            <p className="mt-4 max-w-prose text-xl leading-relaxed whitespace-pre-line sm:text-2xl">{step.text}</p>
            {stepImg && (
              <Image
                src={stepImg}
                alt=""
                width={960}
                height={600}
                className="mt-5 w-full max-w-2xl rounded-2xl object-cover"
              />
            )}
          </div>
        </main>
      </div>

      {/* What a toast says keeps clear of it (app/globals.css). */}
      <footer data-cook-bar className="edge-to-edge foot-fade sticky bottom-[calc(var(--foot)-var(--foot-most))] pb-[max(0.75rem,var(--foot-most))]">
        <div className="@container mx-auto max-w-5xl px-4">
          <div className="flex items-center justify-between gap-3">
            <Button variant="secondary" size="lg" className={cn(FOOT, 'px-5 mouse:px-5')} onClick={prev} disabled={index === 0}>
              <ChevronLeft className="size-5" /> {t('cookMode.prev')}
            </Button>
            {index === last ? (
              <Button size="lg" className={cn(FOOT, 'px-6 mouse:px-6')} onClick={finish}>
                <CircleCheck className="size-5" /> {t('cookMode.finish')}
              </Button>
            ) : (
              <Button size="lg" className={cn(FOOT, 'px-6 mouse:px-6')} onClick={next}>
                {t('cookMode.next')} <ChevronRight className="size-5" />
              </Button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile: the list slides over the step instead of pushing it off-screen. */}
      {panelOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            className="absolute inset-0 bg-black/50"
            aria-label={t('common.close')}
            onClick={closePanel}
          />
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cook-panel-title"
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl bg-popover pt-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,var(--foot-most))] pl-[max(1rem,env(safe-area-inset-left))] outline-none"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id="cook-panel-title" className="text-xl">{t('detail.ingredients')}</h2>
              <Button variant="ghost" size="icon" onClick={closePanel} aria-label={t('common.close')}>
                <X className="size-5" />
              </Button>
            </div>
            {ingredientList}
          </div>
        </div>
      )}
    </div>
  )
}

// Holds the screen awake while cooking. Browsers drop the lock whenever the tab
// is hidden (locking the phone, switching apps), so it is re-acquired on the way
// back instead of silently staying off. Unsupported browsers just report false.
function useScreenWakeLock(): boolean {
  const [awake, setAwake] = useState(false)

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return

    let sentinel: WakeLockSentinel | null = null
    let cancelled = false

    async function acquire() {
      if (cancelled || document.visibilityState !== 'visible') return
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) { void lock.release(); return }
        sentinel = lock
        setAwake(true)
        lock.addEventListener('release', () => {
          // Dropped by the browser (tab hidden, battery saver). Clear the
          // handle so coming back to the tab re-acquires instead of assuming
          // the lock is still held.
          sentinel = null
          setAwake(false)
        })
      } catch {
        setAwake(false) // denied (e.g. battery saver) — cooking still works
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'visible' && sentinel === null) void acquire()
    }

    void acquire()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      void sentinel?.release()
      sentinel = null
    }
  }, [])

  return awake
}
