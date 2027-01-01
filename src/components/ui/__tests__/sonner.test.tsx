import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { Toaster } from '../sonner'

// Bit by bit: what one timer changes has to be on the page for the next to start.
async function later(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(() => vi.advanceTimersByTimeAsync(Math.min(left, 100)))
}
const notice = (says: string) => screen.queryByText(says)?.closest<HTMLElement>('[data-sonner-toast]') ?? null
const at = { pointerId: 1, clientX: 100, clientY: 700, button: 0 }

// A finger, and what browsers then make of it: a mouse that's come to stay there.
function tap(el: Element, { slip = 0 } = {}) {
  const up = { ...at, clientX: at.clientX + slip }
  fireEvent.pointerDown(el, { ...at, pointerType: 'touch' })
  if (slip) fireEvent.pointerMove(el, { ...up, pointerType: 'touch' })
  fireEvent.pointerUp(el, { ...up, pointerType: 'touch' })
  if (slip) return
  fireEvent.mouseEnter(el)
  fireEvent.mouseMove(el)
  fireEvent.click(el)
}

beforeEach(async () => {
  vi.useFakeTimers()
  Element.prototype.setPointerCapture = () => {}
  render(<Toaster theme="light" />)
  await later(1)
})
afterEach(async () => {
  toast.dismiss()
  await later(20_000)
  vi.useRealTimers()
})

describe('a notice that only says something', () => {
  it('goes by itself after a while', async () => {
    toast.error('That won’t do.')
    await later(3900)
    expect(notice('That won’t do.')).not.toBeNull()
    await later(600)
    expect(notice('That won’t do.')).toBeNull()
  })

  it('goes at once when a finger taps it, and doesn’t stay for being pointed at', async () => {
    toast.error('That won’t do.')
    await later(500)
    tap(screen.getByText('That won’t do.'))
    await later(400)
    expect(notice('That won’t do.')).toBeNull()
  })

  it('goes together with others that say the same, and with none that say something else', async () => {
    toast.error('That won’t do.')
    toast.error('That won’t do.')
    toast.error('Gone from the list.')
    await later(500)
    tap(screen.getAllByText('That won’t do.')[0])
    await later(400)
    expect(notice('That won’t do.')).toBeNull()
    expect(notice('Gone from the list.')).not.toBeNull()
  })

  it('stays for as long as a mouse points at it', async () => {
    toast.error('That won’t do.')
    await later(500)
    const el = screen.getByText('That won’t do.')
    fireEvent.mouseEnter(el)
    fireEvent.pointerDown(el, { ...at, pointerType: 'mouse' })
    fireEvent.pointerUp(el, { ...at, pointerType: 'mouse' })
    await later(30_000)
    expect(notice('That won’t do.')).not.toBeNull()
    fireEvent.mouseLeave(el)
    await later(4500)
    expect(notice('That won’t do.')).toBeNull()
  })

  it('isn’t tapped by a finger that moves on', async () => {
    toast.error('That won’t do.')
    await later(500)
    tap(screen.getByText('That won’t do.'), { slip: 15 })
    await later(400)
    expect(notice('That won’t do.')).not.toBeNull()
  })

  it('goes in its time when a touch is cut off', async () => {
    toast.error('That won’t do.')
    await later(500)
    const el = screen.getByText('That won’t do.')
    fireEvent.pointerDown(el, { ...at, pointerType: 'touch' })
    fireEvent.pointerCancel(el, { ...at, pointerType: 'touch' })
    await later(400)
    expect(notice('That won’t do.')).not.toBeNull()
    await later(4500)
    expect(notice('That won’t do.')).toBeNull()
  })
})

describe('a notice with something to press in it', () => {
  it('stays when it’s tapped beside that, and goes a while after', async () => {
    const undo = vi.fn()
    toast('Taken off.', { action: { label: 'Undo', onClick: undo } })
    await later(500)
    tap(screen.getByText('Taken off.'))
    await later(3900)
    expect(notice('Taken off.')).not.toBeNull()
    fireEvent.click(screen.getByText('Undo'))
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('isn’t pointed at for ever by a finger', async () => {
    toast('Taken off.', { action: { label: 'Undo', onClick: () => {} } })
    await later(500)
    tap(screen.getByText('Taken off.'))
    await later(9000)
    expect(notice('Taken off.')).toBeNull()
  })
})
