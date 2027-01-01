import { act, fireEvent, render, screen } from '@testing-library/react'
import { Component, startTransition, useOptimistic, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRouterTransitionStart } from '@/instrumentation-client'
import { useRequest } from '@/lib/use-request'

let answer!: (e?: Error) => void
let heard: string[] = []
beforeEach(() => { heard = [] })
afterEach(() => vi.restoreAllMocks())

// A box to tick, and the page it's on, which is left as Next does it.
function List() {
  const [ticked, tick] = useOptimistic(false)
  const [pending, start] = useRequest()
  const save = () => start(async (stillHere) => {
    tick(true)
    await new Promise<void>((done, failed) => { answer = (e) => (e ? failed(e) : done()) })
    heard.push(stillHere() ? 'still here' : 'gone')
  })
  return <button onClick={save}>{ticked ? 'ticked' : 'unticked'}{pending && ', saving'}</button>
}
function App({ says = true }: { says?: boolean }) {
  const [page, setPage] = useState('list')
  const go = (to: string) => {
    if (says) onRouterTransitionStart(`/${to}`)
    startTransition(() => setPage(to))
  }
  return (
    <>
      {page === 'list' ? <List /> : <p>{page}</p>}
      <button onClick={() => go('plan')}>Plan</button>
      <button onClick={() => go('list')}>Same page</button>
    </>
  )
}
const box = () => screen.getByRole('button', { name: /ticked/ })
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })

describe('useRequest', () => {
  it('is waiting till there’s an answer, and shows the change meanwhile', async () => {
    render(<App />)
    await act(async () => { fireEvent.click(box()) })
    expect(box()).toHaveTextContent('ticked, saving')
    await act(async () => answer())
    expect(box()).toHaveTextContent(/^unticked$/)
    expect(heard).toEqual(['still here'])
  })

  // On a weak signal the page tapped after a tick was there only once the tick's
  // answer was.
  it('doesn’t keep them from the next page', async () => {
    render(<App />)
    await act(async () => { fireEvent.click(box()) })
    await press('Plan')
    expect(screen.getByText('plan')).toBeInTheDocument()
    // Carried through all the same.
    await act(async () => answer())
    expect(heard).toEqual(['gone'])
  })

  // What it's there for: without it, React holds the next page back. Should this
  // ever fail, React no longer does, and it can go.
  it('is needed: React holds back a page that doesn’t say it’s coming', async () => {
    render(<App says={false} />)
    await act(async () => { fireEvent.click(box()) })
    await press('Plan')
    expect(box()).toHaveTextContent('ticked, saving')
    await act(async () => answer())
    expect(screen.getByText('plan')).toBeInTheDocument()
  })

  it('knows of them having asked for another page before that’s there', async () => {
    render(<App />)
    await act(async () => { fireEvent.click(box()) })
    await press('Same page')
    expect(box()).toHaveTextContent(/^unticked$/)
    await act(async () => answer())
    expect(heard).toEqual(['gone'])
    // The next time they press it there, they are.
    await act(async () => { fireEvent.click(box()) })
    await act(async () => answer())
    expect(heard).toEqual(['gone', 'still here'])
  })

  it('lets what goes wrong through, unless they’ve gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    class Next extends Component<{ children: ReactNode }, { error: string }> {
      state = { error: '' }
      static getDerivedStateFromError(e: Error) { return { error: e.message } }
      render() { return this.state.error || this.props.children }
    }
    const first = render(<Next><App /></Next>)
    await act(async () => { fireEvent.click(box()) })
    await press('Plan')
    await act(async () => answer(new Error('late')))
    expect(screen.getByText('plan')).toBeInTheDocument()
    first.unmount()

    render(<Next><App /></Next>)
    await act(async () => { fireEvent.click(box()) })
    await act(async () => answer(new Error('on to the room')))
    expect(screen.getByText('on to the room')).toBeInTheDocument()
  })

  it('leaves nothing listening', async () => {
    const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener')
    render(<App />)
    for (let i = 0; i < 3; i++) {
      await act(async () => { fireEvent.click(box()) })
      await act(async () => answer())
    }
    const count = (calls: unknown[][]) => calls.filter(([type]) => type === 'recipego:leaving').length
    expect([count(add.mock.calls), count(remove.mock.calls)]).toEqual([3, 3])
  })
})
