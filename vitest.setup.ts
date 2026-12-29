import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// There's no server to catch up with here; lib/__tests__/catch-up.test.ts has the
// real one.
vi.mock('@/lib/catch-up', () => ({ catchUp: vi.fn() }))

afterEach(() => {
  cleanup()
})
