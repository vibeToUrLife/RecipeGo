'use client'
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useT } from '@/components/i18n-provider'
import { isComposing } from '@/lib/ime'
import { readRow, settle, shownAs, type From, type Stored, type Typed } from '@/lib/recipe/ingredient-text'
import { LIST_MARK } from '@/lib/recipe/parse-ingredient'
import { cn } from '@/lib/utils'

interface Row { id: string; typed: Typed; from?: From }
const EMPTY: Typed = { name: '', amount: '' }
const isEmpty = ({ typed }: Row) => !typed.name.trim() && !typed.amount.trim()

// How wide a text is, in letters as high as they're wide: Chinese ones are.
const letters = (text: string) => [...text].reduce((wide, letter) => wide + (letter > '⺀' ? 1 : 0.58), 0)

// A recipe's ingredients, each on a line of its own: 鸡胸 200g, as one would write
// it down, or what it is and how much of it in the two boxes that it then goes
// into. What the line comes to is read from it (lib/recipe/ingredient-text.ts)
// and sent along in hidden boxes, the way it's kept.
export function IngredientRows({ ingredients, onChange }: { ingredients: Stored[]; onChange: () => void }) {
  const t = useT()
  const [rows, setRows] = useState<Row[]>(() => ingredients.map((stored, i) => {
    const from = shownAs(stored, t)
    return { id: `ing-${i}`, typed: from.typed, from }
  }))
  const nextId = useRef(ingredients.length)
  const newId = () => `ing-${nextId.current++}`
  const names = useRef(new Map<string, HTMLInputElement>())

  // What's typed before the page has come to life is in its boxes, and nowhere else.
  useEffect(() => {
    setRows((now) => {
      const inBoxes = now.map((row) => {
        const name = names.current.get(row.id), amount = name?.parentElement?.querySelector<HTMLInputElement>('label input')
        return { name: name?.value ?? row.typed.name, amount: amount?.value ?? row.typed.amount }
      })
      const same = now.every(({ typed }, i) => typed.name === inBoxes[i].name && typed.amount === inBoxes[i].amount)
      return same ? now : now.map((row, i) => ({ ...row, typed: inBoxes[i] }))
    })
  }, [])
  // Rows that come, go or are told apart: no box says so itself.
  const first = useRef(rows)
  useEffect(() => { if (rows !== first.current) onChange() }, [onChange, rows])

  const change = (id: string, typed: Partial<Typed>) =>
    setRows((now) => now.map((row) => (row.id === id ? { ...row, typed: { ...row.typed, ...typed } } : row)))
  const settled = (row: Row): Row => ({ id: row.id, ...settle(row.typed, row.from, t) })
  const done = (id: string) => setRows((now) => now.map((row) => (row.id === id ? settled(row) : row)))

  // A phone brings up its keyboard for a box that's given the cursor only within
  // the tap or keystroke itself, and a new row isn't there until React has
  // rendered it: so that's made to happen there and then.
  function goOn(next: (now: Row[]) => Row[], to: string) {
    flushSync(() => setRows(next))
    names.current.get(to)?.focus()
  }

  // To a new row, or to the last one if nothing's in it yet.
  function add() {
    const last = rows.at(-1)
    if (last && isEmpty(last)) return names.current.get(last.id)?.focus()
    const id = newId()
    goOn((now) => [...now, { id, typed: EMPTY }], id)
  }

  // Enter means "next ingredient": on to the next row, a new one at the end. Not
  // from a row with nothing in it, so holding it down can't stack up blank ones.
  function keyDown(e: KeyboardEvent<HTMLInputElement>, row: Row, i: number) {
    if (e.key !== 'Enter' || isComposing(e)) return
    e.preventDefault()
    const next = rows[i + 1]?.id ?? (isEmpty(row) ? null : newId())
    if (!next) return
    goOn((now) => {
      const all = now.map((other) => (other.id === row.id ? settled(other) : other))
      return all.some((other) => other.id === next) ? all : [...all, { id: next, typed: EMPTY }]
    }, next)
  }

  // A list that's pasted has a row for each of its lines, without the numbers or
  // dots it may have had.
  function paste(e: ClipboardEvent<HTMLInputElement>, row: Row) {
    const { selectionStart, selectionEnd, value } = e.currentTarget
    const pasted = value.slice(0, selectionStart ?? value.length) + e.clipboardData.getData('text') + value.slice(selectionEnd ?? value.length)
    const texts = pasted.split(/\r\n|\r|\n/).map((line) => line.trim().replace(LIST_MARK, '')).filter(Boolean)
    if (texts.length < 2) return
    e.preventDefault()
    const ids = texts.map((_, i) => (i === 0 ? row.id : newId()))
    const added = texts.slice(1).map((name, i) => settled({ id: ids[i + 1], typed: { ...EMPTY, name } }))
    goOn(
      (now) => now.flatMap((other) => (other.id === row.id ? [settled({ ...other, typed: { ...other.typed, name: texts[0] } }), ...added] : [other])),
      ids.at(-1)!,
    )
  }

  return (
    <div className="space-y-1.5">
      {rows.map((row, i) => {
        const { name, qty, unit } = readRow(row.typed, row.from)
        const { amount } = row.typed
        return (
          <div
            key={row.id}
            className="flex items-center rounded-lg bg-card focus-within:ring-2 focus-within:ring-ring"
          >
            <input type="hidden" name="ing_name" value={name} />
            <input type="hidden" name="ing_qty" value={qty} />
            <input type="hidden" name="ing_unit" value={unit} />
            <input
              value={row.typed.name}
              onChange={(e) => change(row.id, { name: e.target.value })}
              onBlur={() => done(row.id)}
              onKeyDown={(e) => keyDown(e, row, i)}
              onPaste={(e) => paste(e, row)}
              ref={(box) => {
                if (box) names.current.set(row.id, box)
                else names.current.delete(row.id)
              }}
              aria-label={`${t('form.ingredientName')} ${i + 1}`}
              autoComplete="off"
              enterKeyHint="next"
              className="h-11 min-w-0 flex-1 bg-transparent pr-1 pl-3 text-base outline-none mouse:h-9 mouse:text-sm"
            />
            {/* All of the row's height is its to press, not just what's coloured. */}
            <label className="flex h-11 shrink-0 cursor-text items-center mouse:h-9">
              <input
                value={amount}
                onChange={(e) => change(row.id, { amount: e.target.value })}
                onBlur={() => done(row.id)}
                onKeyDown={(e) => keyDown(e, row, i)}
                aria-label={row.typed.name.trim() ? t('cook.amountAria', { name: row.typed.name.trim() }) : `${t('form.qty')} ${i + 1}`}
                placeholder={t('form.qty')}
                autoComplete="off"
                enterKeyHint="next"
                style={{ width: `${Math.min(8.5, Math.max(2.5, letters(amount || t('form.qty')))) + 1.3}em` }}
                className={cn(
                  'h-8 rounded-md px-2 text-center text-base outline-none placeholder:text-muted-foreground mouse:h-6.5 mouse:text-sm',
                  amount ? 'bg-secondary font-medium' : 'bg-transparent',
                )}
              />
            </label>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              aria-label={`${t('form.removeIngredient')}${row.typed.name.trim() && `: ${row.typed.name.trim()}`}`}
              onClick={() => setRows((now) => now.filter((other) => other.id !== row.id))}
            >
              <X />
            </Button>
          </div>
        )
      })}
      <Button variant="ghost" className="h-auto min-h-11 w-full justify-start rounded-lg border px-3 text-left whitespace-normal mouse:h-auto mouse:min-h-9 mouse:w-auto" onClick={add}>{t('form.addIngredient')}</Button>
    </div>
  )
}
