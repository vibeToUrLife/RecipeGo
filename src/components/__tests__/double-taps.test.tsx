import { useState } from 'react'
import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DoubleTaps } from '@/components/double-taps'

// A pop-up's button, which closes it, over the bar at the foot of the page.
const save = vi.fn(), open = vi.fn()
function Page() {
  const [asking, setAsking] = useState(true)
  return (
    <>
      <DoubleTaps />
      {asking && <button onClick={() => { save(); setAsking(false) }}>Save</button>}
      <button onClick={open}><b>Plan</b></button>
      <label>Salt <input type="checkbox" /></label>
    </>
  )
}
const taps = (el: Element, at: number, { x = 100, y = 700, held = 60 } = {}) => {
  for (const [type, when] of [['pointerDown', at], ['click', at + held]] as const) {
    const event = createEvent[type](el, { clientX: x, clientY: y, detail: 1 })
    Object.defineProperties(event, { timeStamp: { value: when }, clientX: { value: x }, clientY: { value: y } })
    fireEvent(el, event)
  }
}
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  save.mockClear()
  open.mockClear()
  render(<Page />)
})

describe('a double tap', () => {
  it('doesn’t press what has come up under it meanwhile, nor does a third', () => {
    taps(button('Save'), 1000)
    taps(button('Plan'), 1250, { x: 104, y: 695 })
    taps(screen.getByText('Plan'), 1500)
    expect([save.mock.calls.length, open.mock.calls.length]).toEqual([1, 0])
    taps(button('Plan'), 2500)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('presses the same button twice', () => {
    taps(button('Plan'), 1000)
    taps(screen.getByText('Plan'), 1150)
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('isn’t one somewhere else on the screen, or a while later', () => {
    taps(button('Save'), 1000)
    taps(button('Plan'), 1200, { x: 160 })
    taps(button('Plan'), 1700)
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('isn’t a press that’s held', () => {
    taps(button('Save'), 1000)
    taps(button('Plan'), 1200, { held: 1500 })
    expect(open).toHaveBeenCalledTimes(1)
  })
})

it('leaves a label to tick its box, and the keyboard to press what it likes', async () => {
  const user = userEvent.setup()
  await user.click(screen.getByText('Salt'))
  expect(screen.getByRole('checkbox')).toBeChecked()
  await user.click(button('Save'))
  button('Plan').focus()
  await user.keyboard('{Enter}')
  fireEvent.click(button('Plan'))
  expect(open).toHaveBeenCalledTimes(2)
})
