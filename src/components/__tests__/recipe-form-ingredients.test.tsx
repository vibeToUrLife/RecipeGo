import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RecipeForm } from '@/components/recipe-form'
import type { RecipeWithChildren } from '@/lib/db-types'
import { translate } from '@/lib/i18n'

// The server action and the uploader are irrelevant to the ingredient rows.
vi.mock('@/app/recipes/actions', () => ({ saveRecipe: vi.fn(), saveRecipeImageAction: vi.fn() }))
vi.mock('@/components/image-upload', () => ({ ImageUpload: () => null, usePhoto: () => ({ busy: false, pick: () => {}, image: null, inputs: null }) }))
vi.mock('@/components/i18n-provider', () => ({
  useT: () => (key: string, vars?: Record<string, string | number>) => translate('zh', key, vars),
}))
beforeEach(() => localStorage.clear())

type Given = [name: string, quantity?: number | null, unit?: string | null]
const recipe = (...given: Given[]): RecipeWithChildren => ({
  id: 'r1', user_id: 'u1', title: 'Roast Chicken', description: null, image_path: null, servings: 2,
  prep_minutes: null, cook_minutes: null, difficulty: null, source_url: null,
  created_at: '2026-07-18T00:00:00Z', updated_at: '2026-07-18T00:00:00Z',
  room_id: null, category: null, kind: 'other', favourite: false,
  ingredients: given.map(([name, quantity = null, unit = null], i) => ({
    id: `i${i}`, recipe_id: 'r1', name, quantity, unit: unit as null, category: 'Other' as const, position: i,
  })),
  steps: [],
})
const fresh = () => render(<RecipeForm owner="u1" rooms={[]} />)
const open = (...given: Given[]) => render(<RecipeForm owner="u1" recipe={recipe(...given)} rooms={[]} />)

const nameBoxes = () => screen.getAllByRole('textbox', { name: /^食材 \d+$/ }) as HTMLInputElement[]
const amountBoxes = () => screen.getAllByPlaceholderText('数量') as HTMLInputElement[]
const rows = () => nameBoxes().map((box, i) => [box.value, amountBoxes()[i].value])
const sent = () => {
  const form = new FormData(document.querySelector('form')!)
  const [names, quantities, units] = ['ing_name', 'ing_qty', 'ing_unit'].map((field) => form.getAll(field))
  return names.map((name, i) => [name, quantities[i], units[i]])
}
const add = () => screen.getByRole('button', { name: '＋ 添加食材' })

describe('the add ingredient button', () => {
  // A phone brings up its keyboard only for a box that gets the cursor within the
  // tap itself, so that's when it's looked at: not once everything has settled.
  it('has the cursor in the new row while the tap is still going on', () => {
    open(['面粉'], ['黄油'])
    let during: Element | null = null
    document.addEventListener('click', () => { during = document.activeElement }, { once: true })
    fireEvent.click(add())
    expect(rows().map(([name]) => name)).toEqual(['面粉', '黄油', ''])
    expect(during).toBe(nameBoxes()[2])
  })

  it('goes on to the row after it, telling the amount from what was typed', async () => {
    fresh()
    await userEvent.type(nameBoxes()[0], '鸡胸 200g')
    await userEvent.click(add())
    await userEvent.keyboard('葱 1根')
    await userEvent.click(add())
    await userEvent.keyboard('油')
    expect(rows()).toEqual([['鸡胸', '200 克'], ['葱', '1 个'], ['油', '']])
    expect(sent()).toEqual([['鸡胸', '200', 'g'], ['葱', '1', 'piece'], ['油', '', '']])
  })

  it('goes to the last row if that has nothing in it, rather than adding another', async () => {
    fresh()
    await userEvent.click(add())
    expect(nameBoxes()).toHaveLength(1)
    expect(nameBoxes()[0]).toHaveFocus()
  })
})

describe('Enter in an ingredient', () => {
  it('goes on to the next one, a new one at the end, so a whole list can be typed', async () => {
    fresh()
    await userEvent.click(nameBoxes()[0])
    await userEvent.keyboard('鸡胸 200g{Enter}2个鸡蛋{Enter}盐 少许{Enter}')
    expect(rows()).toEqual([['鸡胸', '200 克'], ['鸡蛋', '2 个'], ['盐', '适量'], ['', '']])
    expect(nameBoxes()[3]).toHaveFocus()
    expect(sent().slice(0, 3)).toEqual([['鸡胸', '200', 'g'], ['鸡蛋', '2', 'piece'], ['盐', '', 'to taste']])
  })

  it('goes to the row that’s there instead of adding one, from the amount too', async () => {
    open(['面粉'], ['黄油'])
    await userEvent.click(nameBoxes()[0])
    await userEvent.keyboard('{Enter}')
    expect(nameBoxes()[1]).toHaveFocus()
    await userEvent.click(amountBoxes()[0])
    await userEvent.keyboard('200g{Enter}')
    expect(nameBoxes()[1]).toHaveFocus()
    expect(rows()).toEqual([['面粉', '200 克'], ['黄油', '']])
  })

  // Typing Chinese, Enter also finishes the word being spelled.
  it('stays in the row for the Enter that finishes a Chinese word', () => {
    open(['mianfen'])
    nameBoxes()[0].focus()
    fireEvent.keyDown(nameBoxes()[0], { key: 'Enter', isComposing: true })
    fireEvent.keyDown(nameBoxes()[0], { key: 'Enter', keyCode: 229 }) // Safari
    expect(nameBoxes()).toHaveLength(1)
    expect(nameBoxes()[0]).toHaveFocus()
  })

  it('will not stack up blank rows when it’s held on an empty last one', async () => {
    fresh()
    await userEvent.click(nameBoxes()[0])
    await userEvent.keyboard('{Enter}{Enter}{Enter}')
    expect(nameBoxes()).toHaveLength(1)
  })

  it('does not submit the form', async () => {
    const onSubmit = vi.fn((e: Event) => e.preventDefault())
    open(['面粉'])
    document.querySelector('form')!.addEventListener('submit', onSubmit)
    await userEvent.click(nameBoxes()[0])
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(nameBoxes()).toHaveLength(2))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('what a row comes to', () => {
  it('is what the recipe has, to the last digit, unless it’s changed', async () => {
    open(['糖', 0.33333333, 'cup'], ['牛奶（盒）', 2], ['盐', null, 'to taste'], ['油'])
    expect(rows()).toEqual([['糖', '⅓ 杯'], ['牛奶', '2 盒'], ['盐', '适量'], ['油', '']])
    const asStored = [['糖', '0.33333333', 'cup'], ['牛奶（盒）', '2', ''], ['盐', '', 'to taste'], ['油', '', '']]
    expect(sent()).toEqual(asStored)
    // Been through with the cursor, it's still that.
    for (const box of [...nameBoxes(), ...amountBoxes()]) await userEvent.click(box)
    await userEvent.tab()
    expect(sent()).toEqual(asStored)
    expect(rows()[0]).toEqual(['糖', '⅓ 杯'])
  })

  it('is right at any time, also with the cursor still in it', async () => {
    fresh()
    await userEvent.type(nameBoxes()[0], '鸡胸 200g')
    expect(rows()).toEqual([['鸡胸 200g', '']])
    expect(sent()).toEqual([['鸡胸', '200', 'g']])
  })

  it('is told from the amount’s own box as well', async () => {
    open(['鸡胸', 200, 'g'])
    await userEvent.clear(amountBoxes()[0])
    await userEvent.type(amountBoxes()[0], '1.5kg')
    await userEvent.tab()
    expect(rows()).toEqual([['鸡胸', '1½ 千克']])
    expect(sent()).toEqual([['鸡胸', '1.5', 'kg']])
  })

  it('keeps an amount it can’t make out with the name', async () => {
    fresh()
    await userEvent.type(nameBoxes()[0], '葱')
    await userEvent.type(amountBoxes()[0], '一撮撮')
    await userEvent.tab()
    expect(rows()).toEqual([['葱', '一撮撮']])
    expect(sent()).toEqual([['葱（一撮撮）', '', '']])
  })
})

describe('a list that’s pasted', () => {
  it('has a row for each of its lines, with the cursor in the last', async () => {
    open(['面粉'], ['黄油'])
    await userEvent.click(nameBoxes()[0])
    await userEvent.clear(nameBoxes()[0])
    await userEvent.paste('鸡胸 200g\r\n葱 1根\n\n  酱油1.5勺 \n')
    expect(rows().map(([name]) => name)).toEqual(['鸡胸', '葱', '酱油', '黄油'])
    expect(sent().slice(0, 3)).toEqual([['鸡胸', '200', 'g'], ['葱', '1', 'piece'], ['酱油', '1.5', 'tbsp']])
    expect(nameBoxes()[2]).toHaveFocus()
  })

  it('has none of the numbers or dots the list had', async () => {
    fresh()
    await userEvent.click(nameBoxes()[0])
    await userEvent.paste('1. 鸡胸 200g\n2. 葱花\n• 冰糖\n4、盐 1勺')
    expect(sent()).toEqual([['鸡胸', '200', 'g'], ['葱花', '', ''], ['冰糖', '', ''], ['盐', '1', 'tbsp']])
  })

  // 鸡蛋盐, it was.
  it('begun with a new line, doesn’t run into what’s there already', async () => {
    fresh()
    await userEvent.click(nameBoxes()[0])
    await userEvent.keyboard('鸡蛋')
    await userEvent.paste('\n盐 1勺')
    expect(sent()).toEqual([['鸡蛋', '', ''], ['盐', '1', 'tbsp']])
  })

  it('is typed where the cursor is when it’s only one line', async () => {
    fresh()
    await userEvent.click(nameBoxes()[0])
    await userEvent.keyboard('鸡')
    await userEvent.paste('胸 200g\n')
    expect(nameBoxes()).toHaveLength(1)
    expect(sent()).toEqual([['鸡胸', '200', 'g']])
  })
})

it('takes a row away, and says which one', async () => {
  open(['面粉', 200, 'g'], ['黄油'], ['鸡蛋', 2])
  await userEvent.click(screen.getByRole('button', { name: '去掉这个食材: 黄油' }))
  expect(rows()).toEqual([['面粉', '200 克'], ['鸡蛋', '2']])
  expect(sent()).toEqual([['面粉', '200', 'g'], ['鸡蛋', '2', '']])
})
