import { NextResponse } from 'next/server'
import { PAGE_COLOURS } from '@/lib/page-colours'

// The page for when the sign-in service doesn't answer and nothing can be shown
// without it: they're still signed in, and trying again shortly is all there is
// to do. It's written out here as no page of the app can be drawn.
const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RecipeGo</title>
<style>
  :root { color-scheme: light dark; --page: ${PAGE_COLOURS.light}; --ink: #111113; }
  @media (prefers-color-scheme: dark) { :root { --page: ${PAGE_COLOURS.dark}; --ink: #fff; } }
  body { margin: 0; padding: 30vh 1.25rem 0; background: var(--page); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; text-align: center; }
  a { display: inline-block; padding: .6rem 1.25rem; border-radius: 999px; background: var(--ink); color: var(--page); font-weight: 600; text-decoration: none; }
</style></head>
<body><p>暂时连不上，请过一会儿再试。<br>RecipeGo can’t be reached right now. Please try again in a moment.</p><p><a href="">重试 · Try again</a></p></body></html>`

export const unavailable = () =>
  new NextResponse(PAGE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '10', 'Cache-Control': 'no-store' } })
