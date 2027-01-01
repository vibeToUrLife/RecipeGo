'use client'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowDown, ArrowUp, Camera, Ellipsis, GripVertical, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { usePhoto } from '@/components/image-upload'
import { useT } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

interface Step { id: string; text: string; photo: string }

// A recipe's steps. What's seldom wanted of one, a photo or another place, is in
// a menu of its own.
export function StepRows({ steps: first, onChange, onBusy }: {
  steps: { text: string; photo: string }[]
  onChange: () => void
  onBusy: (busy: boolean) => void
}) {
  const t = useT()
  const [steps, setSteps] = useState<Step[]>(() => first.map((step, i) => ({ id: `step-${i}`, ...step })))
  const nextId = useRef(first.length)
  const boxes = useRef(new Map<string, HTMLTextAreaElement>())
  const begun = useRef(steps)
  useEffect(() => { if (steps !== begun.current) onChange() }, [onChange, steps])

  // With a mouse a step is dragged to its place by its grip. It can only be while
  // that's held, so dragging never gets in the way of selecting text in the
  // boxes. Rows are keyed, so the real boxes move, and what's typed in them (which
  // only they hold) goes with them; the numbers are given anew on saving.
  const [held, setHeld] = useState<string | null>(null)
  const [dragged, setDragged] = useState<string | null>(null)

  const move = (id: string, to: (from: number, now: Step[]) => number) => setSteps((now) => {
    const from = now.findIndex((step) => step.id === id), at = to(from, now)
    if (from < 0 || at < 0 || at >= now.length || at === from) return now
    const next = now.filter((step) => step.id !== id)
    next.splice(at, 0, now[from])
    return next
  })

  // With the cursor in it: see IngredientRows.
  function add() {
    const last = steps.at(-1), box = last && boxes.current.get(last.id)
    if (box && !box.value.trim() && !box.closest('[data-step]')?.querySelector('img')) return box.focus()
    const id = `step-${nextId.current++}`
    flushSync(() => setSteps((now) => [...now, { id, text: '', photo: '' }]))
    boxes.current.get(id)?.focus()
  }

  return (
    <div className="space-y-2">
      {steps.map((step, i) => (
        <div
          key={step.id}
          data-step
          draggable={held === step.id}
          onDragStart={(e) => {
            setDragged(step.id)
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', '') // Firefox needs data to start a drag
          }}
          onDragEnter={() => { if (dragged) move(dragged, (_, now) => now.findIndex((other) => other.id === step.id)) }}
          onDragOver={(e) => { if (dragged) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' } }}
          onDrop={(e) => e.preventDefault()}
          onDragEnd={() => { setDragged(null); setHeld(null) }}
          className={cn('flex gap-2 rounded-lg', dragged === step.id && 'opacity-50 ring-2 ring-ring')}
        >
          <button
            type="button"
            aria-label={t('form.dragToReorder')}
            title={t('form.dragToReorder')}
            onPointerDown={() => setHeld(step.id)}
            onPointerUp={() => setHeld(null)}
            onPointerCancel={() => setHeld(null)}
            className="relative hidden cursor-grab touch-none items-start pt-3 text-muted-foreground after:absolute after:inset-y-0 after:-right-2 after:-left-3 hover:text-foreground active:cursor-grabbing mouse:flex"
          >
            <GripVertical className="size-4" />
          </button>
          <StepBox
            number={i + 1}
            step={step}
            onBusy={onBusy}
            box={(el) => {
              if (el) boxes.current.set(step.id, el)
              else boxes.current.delete(step.id)
            }}
            onUp={i > 0 ? () => move(step.id, (from) => from - 1) : undefined}
            onDown={i < steps.length - 1 ? () => move(step.id, (from) => from + 1) : undefined}
            onRemove={() => setSteps((now) => now.filter((other) => other.id !== step.id))}
          />
        </div>
      ))}
      <Button variant="ghost" className="h-auto min-h-11 w-full justify-start rounded-lg border px-3 text-left whitespace-normal mouse:h-auto mouse:min-h-9 mouse:w-auto" onClick={add}>{t('form.addStep')}</Button>
    </div>
  )
}

// A box as tall as what's in it. Where the browser can't do that by itself (an
// iPhone before iOS 26.2), it's measured, and again when the phone is turned.
const GROWS = typeof CSS !== 'undefined' && !!CSS.supports?.('field-sizing', 'content')
function fit(box: HTMLTextAreaElement | null) {
  if (!box || GROWS) return
  box.style.height = 'auto'
  box.style.height = `${box.scrollHeight}px`
}

function StepBox({ number, step, box, onBusy, onUp, onDown, onRemove }: {
  number: number
  step: Step
  box: (el: HTMLTextAreaElement | null) => void
  onBusy: (busy: boolean) => void
  onUp?: () => void
  onDown?: () => void
  onRemove: () => void
}) {
  const t = useT()
  const { busy, pick, image, inputs } = usePhoto({ name: 'step_image', defaultPath: step.photo, onBusy })
  const own = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const measure = () => fit(own.current)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return (
    <div className="min-w-0 flex-1 rounded-lg bg-card focus-within:ring-2 focus-within:ring-ring">
      <div className="flex items-start">
        <span className="w-9 shrink-0 pt-2.5 text-center text-base font-bold tabular-nums mouse:pt-2 mouse:text-sm">{number}</span>
        <textarea
          name="step_text"
          rows={1}
          aria-label={`${t('form.describeStep')} ${number}`}
          placeholder={t('form.describeStep')}
          defaultValue={step.text}
          onInput={(e) => fit(e.currentTarget)}
          ref={(el) => {
            own.current = el
            box(el)
          }}
          className="field-sizing-content min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-base outline-none placeholder:text-muted-foreground mouse:min-h-9 mouse:py-2 mouse:text-sm"
        />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="text-muted-foreground mouse:size-9" aria-label={t('form.stepMenu', { n: number })} />}>
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-40">
            <DropdownMenuItem onClick={pick} disabled={busy}><Camera />{t(image ? 'img.changeImage' : 'form.photo')}</DropdownMenuItem>
            {/* These leave the menu open, for it to be moved on from there. */}
            <DropdownMenuItem onClick={onUp} disabled={!onUp} closeOnClick={false}><ArrowUp />{t('form.moveStepUp')}</DropdownMenuItem>
            <DropdownMenuItem onClick={onDown} disabled={!onDown} closeOnClick={false}><ArrowDown />{t('form.moveStepDown')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onRemove}><Trash2 />{t('form.removeStep')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {inputs}
      {(image || busy) && (
        <div className="pb-3 pl-9">
          <button type="button" onClick={pick} disabled={busy} aria-label={busy ? t('img.uploading') : t('img.changeImage')} className="flex size-20 items-center justify-center overflow-hidden rounded-md bg-secondary text-xs text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            {busy ? t('img.uploading') : image}
          </button>
        </div>
      )}
    </div>
  )
}
