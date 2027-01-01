'use client'
import { PAGE_COLOURS } from '@/lib/page-colours'
import { useRecovery } from '@/lib/use-recovery'

// The app's look without its stylesheet, in the theme the phone is set to.
const STYLE = `
  :root { color-scheme: light dark; --page: ${PAGE_COLOURS.light}; --ink: #111113; }
  @media (prefers-color-scheme: dark) { :root { --page: ${PAGE_COLOURS.dark}; --ink: #fff; } }
  body { margin: 0; background: var(--page); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; }
  main { display: grid; place-items: center; min-height: 100vh; padding: 0 1.5rem; text-align: center; }
  h1 { margin: 0 0 .5rem; font-size: 1.5rem; line-height: 1.3; }
  p { margin: 0 0 1.25rem; }
  button { min-height: 2.75rem; padding: 0 1.25rem; border: 0; border-radius: 999px; background: var(--ink); color: var(--page); font: inherit; font-weight: 600; cursor: pointer; }
`

// A failure in the root layout itself, which app/error.tsx sits inside and so
// can't catch. It takes the layout's place, so it brings its own page, and no
// stylesheet or language: it reloads like app/error.tsx does, over the welcome
// animation's first frame, and only when that doesn't help says so, in both
// languages.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const reloading = useRecovery(error)

  return (
    <html lang="zh">
      <body>
        <style>{STYLE}</style>
        {!reloading && (
          <main>
            <div>
              <h1>出了点问题 · Something went wrong</h1>
              <p>RecipeGo 没能加载出来，请稍后再试。<br />RecipeGo didn’t load. Please try again in a moment.</p>
              <button type="button" onClick={() => window.location.reload()}>重新载入 · Reload</button>
              {error.digest && <p style={{ marginTop: '1.25rem', fontFamily: 'monospace', fontSize: '0.75rem' }}>{error.digest}</p>}
            </div>
          </main>
        )}
      </body>
    </html>
  )
}
