import { NextResponse } from 'next/server'

// The page for when the sign-in service doesn't answer and nothing can be shown
// without it: they're still signed in, and trying again shortly is all there is
// to do. It's written out here as no page of the app can be drawn.
const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RecipeGo</title>
<style>
  :root { color-scheme: light dark; --bg: #fefdfc; --fg: #3b2f25; --accent: #c65d3b; }
  @media (prefers-color-scheme: dark) { :root { --bg: #0a0907; --fg: #f3f1ec; --accent: #e07a4d; } }
  body { margin: 0; padding: 30vh 1.25rem 0; background: var(--bg); color: var(--fg); font: 16px/1.6 system-ui, sans-serif; text-align: center; }
  a { color: var(--accent); font-size: 1.1rem; }
</style></head>
<body><p>暂时连不上，请过一会儿再试。<br>RecipeGo can’t be reached right now. Please try again in a moment.</p><p><a href="">重试 · Try again</a></p></body></html>`

export const unavailable = () =>
  new NextResponse(PAGE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '10', 'Cache-Control': 'no-store' } })
