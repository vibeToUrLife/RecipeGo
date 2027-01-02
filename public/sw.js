// RecipeGo's service worker. Its jobs: keep the shopping list open in a shop
// with no signal, and show the notifications the server sends when someone in
// a room changes its meal plan or shopping list.
//
// - A shopping list page comes from the network when there is one, keeping a
//   copy; with none (or one too weak to bring it in a few seconds), or the
//   server failing, the copy. So it does when tapped to from another page of
//   the app.
//   The list also asks for a fresh copy whenever it changes (a "keep"
//   message), as tapping to it from another page fetches no page to keep.
//   The list of a room they've left, or that's been deleted, goes: once the
//   server says so, or the page of their rooms does (a "rooms" message).
// - The app's built files a kept list needs (/_next/static) are kept with it.
//   Their names change with every build, so a kept one is never out of date,
//   and ones no kept list needs any more are cleared away.
// - Any other page asked for offline, or too long in coming, gives way to one
//   listing the lists kept here, which goes on trying for the page.
// - A page the signal goes in the middle of is loaded again, and a built file
//   that doesn't come is asked for again.
// - The login page tells this when no one's signed in (a "forget" message):
//   the kept lists go, and all else kept here. (The welcome animation's copy, which
//   has nothing of theirs in it, is fetched anew.)
// - A notification shows what changed; tapping it opens that list or plan, in
//   the app if it's open already.
// - Opening a page doesn't wait for this worker to start up (on a phone, after
//   a while away, that takes a moment) before asking the server for it: the
//   browser asks straight away, and this takes what comes back (navigation
//   preload).
// - Opening the app ("/") shows the welcome animation at once, from a copy of
//   it kept here, rather than after the server has answered, which can take
//   seconds when it has been asleep. The copy is taken from each page opened
//   (the animation, the page's stylesheet and fonts, kept with it), and before
//   there's been one, from one asked for. While it plays, this asks the server for
//   the page proper, and it goes on to that once it's here; the page carries the
//   animation on from where it had got (lib/welcome.ts). Not before: an iPhone stops
//   drawing a page as soon as it's told to go on to another, and the animation would
//   stand still till then.
const PAGES = 'pages-v1'
const FILES = 'files-v1'
const SHELL = 'shell-v3'
const WELCOME = '/__welcome'
const LAUNCH = '/?launch'
const LAUNCHED = '/__launched'
const WELCOMED_KEY = 'recipego:welcomed'
const SPLASH_STARTED_KEY = 'recipego:splash-started'
const LIST = /^\/(rooms\/[^/]+\/)?shopping-list$/
const BUILT_FILE = /\/_next\/static\/[^"'\s\\<>()]+/g
const SLOW_MS = 6000
const LATE_MS = 10_000
const WEAK_MS = 30_000
const READ_MS = 3000
const AHEAD_MS = 10_000
const BEGUN_MS = 450
const AGAIN_MS = [500, 2000]

// The welcome animation is kept before this takes over from the version before it.
// An iPhone that has the app closed in between just has this in charge the next time,
// and never says so (no "activate"). With no animation kept, opening the app would
// wait for the server, showing the picture the phone took of it as it was put on the
// home screen.
let waiting = false
self.addEventListener('install', (event) => {
  waiting = true
  self.skipWaiting()
  event.waitUntil(firstWelcome())
})

self.addEventListener('activate', (event) => {
  waiting = false
  event.waitUntil((async () => {
    for (const key of await reading(caches.keys(), [])) {
      if (key !== PAGES && key !== FILES && key !== SHELL) await reading(caches.delete(key))
    }
    await self.registration.navigationPreload?.enable().catch(() => {})
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(builtFile(request))
  } else if (url.pathname === LAUNCHED) {
    event.respondWith(launched())
  } else if (request.mode === 'navigate') {
    // What the browser fetched ahead isn't always used: the welcome animation is
    // kept here, and the page it goes on to is here by then. Nor is it waited for:
    // an iPhone drops what isn't used, and never says so. This would be busy with it
    // for good, and the next version of it couldn't take over.
    Promise.resolve(event.preloadResponse).catch(() => {})
    const isApp = url.pathname === '/' && !url.search
    event.respondWith(isApp ? opening(event, url) : answer(event, url))
  } else if (LIST.test(url.pathname) && isTappedTo(request)) {
    event.respondWith(listTappedTo(url, request))
  }
})

self.addEventListener('message', (event) => {
  const { type, path, ids } = event.data ?? {}
  if (type === 'keep' && typeof path === 'string' && LIST.test(path)) event.waitUntil(keep(path))
  else if (type === 'rooms' && Array.isArray(ids)) event.waitUntil(keepOnlyRooms(ids))
  else if (type === 'forget') event.waitUntil(forget().then(firstWelcome))
})

// Every push is shown (a phone may stop delivering them to a site that
// doesn't), with a title and body the server wrote in this phone's language.
self.addEventListener('push', (event) => {
  let notice = {}
  try {
    notice = event.data?.json() ?? {}
  } catch {
    // Not one of ours: shown plainly.
  }
  event.waitUntil(self.registration.showNotification(notice.title || 'RecipeGo', {
    body: notice.body || '',
    tag: notice.tag,
    icon: '/icon-192.png',
    data: { url: notice.url || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const app = open.find((client) => new URL(client.url).origin === url.origin)
    if (app) {
      await app.focus()
      // A page this worker doesn't control can't be sent elsewhere from here.
      if (await app.navigate(url.href).catch(() => null)) return
    }
    await self.clients.openWindow(url.href)
  })())
})

// A page asked for, copied as soon as it arrives, before it's read: a list to keep,
// and the welcome animation.
function answer(event, url) {
  const fresh = fromServer(event)
  const isList = LIST.test(url.pathname)
  const since = forgotten
  event.waitUntil(fresh.then((response) => Promise.all([
    isList && store(url.pathname, response.clone(), since),
    storeWelcome(response.clone(), since),
  ])).catch(() => {}))
  return (isList ? list(url, fresh) : page(url, fresh)).then(ended)
}

// The page from the server: the one the welcome animation goes on to, fetched
// while it was playing; or the one the browser started fetching while this was
// starting up; or, where it didn't (preload off, or not supported), one fetched
// now. No signal fails either way, for the caller to deal with.
async function fromServer(event) {
  return takeAhead(new URL(event.request.url)) ?? (await event.preloadResponse) ?? fetch(event.request)
}

// A page the signal goes in the middle of (a phone going from Wi-Fi to its own
// signal, say) would stand there half drawn for good, as the browser doesn't
// tell the page. Ended where it broke off, it's one the app can tell isn't all
// there, and it loads it again (app/error.tsx). Where too little came for the
// app to run (components/service-worker.tsx notes it does), this script loads
// it again. What's before that gets out of whatever the page broke off in: a
// tag, wherever in it, a comment, or what holds only text. (Between two of
// them, it's a comment of its own, and not seen.)
const BROKEN_OFF = `<!--"'--></script></style></title></textarea></template><script>setTimeout(function(){window.__recipegoRunning||location.reload()},3000)</script>`
const PAGE_END = '</html>'
function ended(response) {
  if (!isPage(response) || !response.body) return response // a redirect, say, has to go as it came
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let html = ''
  const body = new ReadableStream({
    async pull(controller) {
      const { done, value, broke } = await reader.read().catch(() => ({ done: true, broke: true }))
      if (!done) {
        html += decoder.decode(value, { stream: true })
        controller.enqueue(value)
        return
      }
      // Not every browser says that it broke off, rather than ended. (One with
      // no <html> isn't drawn by the app: app/auth/callback's, say.)
      if (!html.includes(PAGE_END) && (broke || html.includes('<html'))) {
        controller.enqueue(new TextEncoder().encode(BROKEN_OFF)) // fails, had they just left it
        weakAt = Date.now()
      }
      controller.close()
    },
    cancel: (reason) => reader.cancel(reason),
  })
  return new Response(body, response)
}

// The app is dead without its files, and the browser asks for each only once.
async function builtFile(request) {
  const kept = await keptIn(FILES, request)
  if (kept) return kept
  for (const wait of AGAIN_MS) {
    try {
      return await fetch(request)
    } catch {
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }
  return fetch(request)
}

// What a promise comes to, or, if that takes longer than ms, what instead() does.
function within(ms, promise, instead) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(instead()), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

// What's kept here, as far as the phone can read it. One whose storage is full,
// or has gone wrong, may not be able to, and may not even say so. The app opens
// on it all the same, as if nothing had been kept.
const reading = (kept, none) => within(READ_MS, kept, () => none).catch(() => none)
const keptIn = (cacheName, request) => reading(caches.match(request, { cacheName }))
const keptLists = () => reading(caches.open(PAGES).then((pages) => pages.keys()), [])

// When the signal last proved too weak: a page was too long in coming, or one
// broke off half way. For a while after, a kept list is opened at once
// rather than waited for again; it catches up by itself.
let weakAt = 0
const patience = () => (Date.now() - weakAt < WEAK_MS ? 0 : SLOW_MS)

async function list(url, fresh) {
  const kept = await keptIn(PAGES, url.pathname)
  if (!kept) return page(url, fresh)
  return within(patience(), fresh.then((response) => (response.status < 500 ? response : kept)), () => {
    weakAt = Date.now()
    return kept
  }).catch(() => kept)
}

// Tapping to a list in the app fetches what's on the page, not the page (nor
// does Next.js, fetching it ahead for a link to it that's on show). When that
// fails, Next.js loads the page after all, which gets the copy. With a signal
// too weak, it would neither come nor fail, for as long as a minute.
const isTappedTo = ({ headers }) =>
  headers.get('RSC') && !headers.get('Next-Router-Prefetch') && !headers.get('Next-Router-Segment-Prefetch')

async function listTappedTo(url, request) {
  const fresh = fetch(request)
  if (!(await keptIn(PAGES, url.pathname))) return fresh
  return within(patience(), fresh, () => {
    weakAt = Date.now()
    return Response.error()
  })
}

// Any other page. One that's too long in coming gives way to the lists kept
// here, if there are any. Asked for again from there, it gets all the time it
// needs, as that stays on show meanwhile. The welcome animation may have waited
// that long for it already.
let gaveUpOn = ''
let waitedFor = ''
function page({ href }, fresh) {
  const again = href === gaveUpOn
  const late = href === waitedFor
  gaveUpOn = waitedFor = ''
  return within(late ? 0 : LATE_MS, fresh, async () => {
    if (again || !(await keptLists()).length) return fresh
    gaveUpOn = href
    weakAt = Date.now()
    return offlinePage()
  }).catch(() => offlinePage())
}

// One fetch per list at a time, however many changes ask for it. Asked for
// meanwhile, it's fetched once more after that: the one under way may be from
// before the last of them.
const keeping = new Map()
const keepAgain = new Set()
function keep(path) {
  if (keeping.has(path)) keepAgain.add(path)
  else {
    const since = forgotten
    keeping.set(path, fetch(path, { credentials: 'same-origin' })
      .then((response) => store(path, response, since))
      .catch(() => {})
      .then(() => {
        keeping.delete(path)
        return keepAgain.delete(path) && keep(path)
      }))
  }
  return keeping.get(path)
}

// Lists, and the welcome animation, are kept one at a time, so clearing away
// the files one no longer needs never takes a file another is still fetching
// for. Nothing asked for before the last "forget" is kept: its owner may have
// just signed out.
let storing = Promise.resolve()
let forgotten = 0
function store(path, response, since) {
  storing = storing.then(() => since === forgotten && keepList(path, response)).catch(() => {})
  return storing
}

function keepOnlyRooms(ids) {
  storing = storing.then(async () => {
    const pages = await caches.open(PAGES)
    for (const request of await pages.keys()) {
      const room = /^\/rooms\/([^/]+)/.exec(new URL(request.url).pathname)?.[1]
      if (room && !ids.includes(room)) await pages.delete(request)
    }
    await keepFiles()
  }).catch(() => {})
  return storing
}

function storeWelcome(response, since) {
  storing = storing.then(() => since === forgotten && keepWelcome(response)).catch(() => {})
  return storing
}

// A copy of the animation with no page opened yet to take it from: off the one page
// there is for everyone, signed in or not, which is in the language they've picked.
function firstWelcome() {
  const since = forgotten
  return within(LATE_MS, fetch('/login/new-password').then((response) => storeWelcome(response, since)), () => {}).catch(() => {})
}

// At once, whatever is still being fetched to be kept, which can take for ever
// on a weak signal; and again after that, as it may have been kept since.
function forget() {
  forgotten++
  ahead = null
  const everything = () => Promise.all([PAGES, FILES, SHELL].map((name) => caches.delete(name))).catch(() => {})
  storing = storing.then(everything)
  return Promise.all([everything(), storing])
}

// A page as the server drew it: not a redirect (to the login page, say), nor
// an error page.
function isPage(response) {
  return response.ok && !response.redirected && (response.headers.get('content-type') ?? '').includes('text/html')
}

// A page is on its way before the list in it has been read, so it's an ordinary
// answer (200) whatever came of that. Only one with the list in it is kept. One
// that says there's no such room (Next.js marks those so) takes the copy away;
// any other, an error's, leaves it for the next time there's no signal.
async function keepList(path, response) {
  if (!isPage(response)) return
  const html = await response.text()
  if (!html.includes(PAGE_END)) return // it broke off
  const pages = await caches.open(PAGES)
  if (html.includes('data-shopping-list')) {
    // Its files come first. After a new version they're all new, and with the
    // signal gone before they're here, the copy there is, with its own, is the
    // better one.
    if (!(await fetchFiles(html)) && (await pages.match(path))) return
    // Marked as a copy, for the list to know to catch up once there's a signal
    // (components/shopping-list-view.tsx).
    await pages.put(path, new Response(html.replace('<html', '<html data-kept'), response))
  } else if (html.includes('<meta name="robots" content="noindex"')) await pages.delete(path)
  else return
  await keepFiles()
}

// Keeps the files a page needs that aren't kept yet. False if the signal goes.
async function fetchFiles(html) {
  const files = await caches.open(FILES)
  const all = await Promise.all([...new Set(html.match(BUILT_FILE))].map(async (path) => {
    const file = new URL(path, self.location.origin).href
    if (await files.match(file)) return true
    const fetched = await fetch(file).catch(() => null)
    if (fetched?.ok) await files.put(file, fetched)
    return fetched !== null
  }))
  return all.every(Boolean)
}

async function keepWelcome(response) {
  if (!isPage(response)) return
  const welcome = welcomePage(await response.text())
  if (!welcome) return
  const shell = await caches.open(SHELL)
  const kept = await shell.match(WELCOME)
  if (kept && (await kept.text()) === welcome && (await keptWelcome())) return
  await shell.put(WELCOME, new Response(welcome, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
  await keepFiles()
}

// The built files the kept lists and welcome animation need, and the fonts
// their stylesheets draw text with; and none other, but for those of the version
// before this while that's still in charge.
async function keepFiles() {
  const needed = new Set()
  for (const name of [PAGES, SHELL]) {
    const cache = await caches.open(name)
    for (const request of await cache.keys()) {
      const html = await (await cache.match(request)).text()
      for (const file of html.match(BUILT_FILE) ?? []) needed.add(new URL(file, self.location.origin).href)
    }
  }
  const files = await caches.open(FILES)
  for (const sheet of [...needed].filter((file) => new URL(file).pathname.endsWith('.css'))) {
    let css = await files.match(sheet)
    if (!css) {
      const fetched = await fetch(sheet).catch(() => null)
      if (!fetched?.ok) continue
      await files.put(sheet, fetched.clone())
      css = fetched
    }
    for (const [, font] of (await css.text()).matchAll(/url\(([^)'"]+\.woff2)\)/g)) needed.add(new URL(font, sheet).href)
  }
  for (const request of await files.keys()) {
    if (!needed.delete(request.url) && !waiting) await files.delete(request)
  }
  await Promise.all([...needed].map(async (file) => {
    const fetched = await fetch(file)
    if (fetched.ok) await files.put(file, fetched)
  }))
}

// Opening the app: the welcome animation kept here, at once, which goes on to
// the page proper; with none kept, the page.
async function opening(event, url) {
  const welcome = await keptWelcome()
  if (!welcome) return answer(event, url)
  event.waitUntil(fetchAhead())
  return welcome
}

// The page proper, fetched while the animation plays; and, once it's here, when
// it came, and its address. That may be another than was asked for, as the server
// sends whoever opens the app to the room they used last, or to the login page.
let ahead = null
function fetchAhead() {
  const mine = ahead = {}
  // Past the browser's own cache, where it would have to wait for the one another
  // window's asking for.
  mine.page = fetch(LAUNCH, { cache: 'no-store' }).then((response) => {
    mine.came = Date.now()
    mine.url = response.url
    // As it came, a browser wouldn't take it from here: it was sent on.
    return new Response(response.body, response)
  })
  return within(LATE_MS, mine.page, () => {}).catch(() => {}) // launched() hears of it
}

// The animation asks where to go on to, and gets its answer once the page is
// here. With no signal, it's left to go on to what there is then (see page); and
// so it is when the page is too long in coming, and there are lists to show.
async function launched() {
  const mine = ahead
  const here = await within(LATE_MS, Promise.resolve(mine?.page), async () => {
    if (!(await keptLists()).length) return mine.page
    waitedFor = new URL(LAUNCH, self.location.origin).href
  }).catch(() => null)
  return new Response(null, { headers: { Location: here ? mine.url : LAUNCH } })
}

// The animation going on to it now gets it. Once, and not much later: by then
// it's out of date.
function takeAhead({ origin, pathname, search }) {
  const mine = ahead
  if (!mine?.came || mine.url !== origin + pathname + search || Date.now() - mine.came > AHEAD_MS) return null
  ahead = null
  return mine.page
}

// The kept welcome animation, if its stylesheet is kept too: drawn without
// it, it would be a mess, and the page is better.
async function keptWelcome() {
  const welcome = await keptIn(SHELL, WELCOME)
  if (!welcome) return null
  for (const file of (await welcome.clone().text()).match(BUILT_FILE) ?? []) {
    if (!(await keptIn(FILES, new URL(file, self.location.origin).href))) return null
  }
  return welcome
}

// Before the animation: the theme, as the page's own script sets it (the
// "theme" next-themes keeps, the phone's own by default); and, in a session
// that hasn't seen the animation, when it started, for the page proper to
// carry it on from. One that has gets the page's colour, and no animation.
const WELCOME_SCRIPT = `(function(){var d=document.documentElement;try{var t=localStorage.getItem('theme')||'system';if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t==='dark'||t==='light'){d.classList.add(t);d.style.colorScheme=t}}catch(e){}try{if(sessionStorage.getItem('${WELCOMED_KEY}'))d.setAttribute('data-welcomed','');else sessionStorage.setItem('${SPLASH_STARTED_KEY}',String(Date.now()))}catch(e){}})()`

// After it: on to the page proper, once that's here, and every part of the
// animation has begun (globals.css), as on an iPhone none would from then on; with
// what's after the "#", the keys a link in an email brings along, if it could only
// lead to the site's own address.
const GO_ON_SCRIPT = `(function(){var still=document.documentElement.hasAttribute('data-welcomed')||matchMedia('(prefers-reduced-motion: reduce)').matches,begun=Date.now()+(still?0:${BEGUN_MS});function go(to){setTimeout(function(){location.replace(to+location.hash)},begun-Date.now())}fetch('${LAUNCHED}').then(function(answer){go(answer.headers.get('Location')||'${LAUNCH}')},function(){go('${LAUNCH}')})})()`

// The welcome animation alone, out of a page as the server drew it: the page's
// <html> and <body> (its fonts), stylesheet and theme colours, and the
// animation, with the script in it that puts their own dishes on its table
// (lib/dishes.ts), held there (no React here to time it: it stays until the page
// proper takes over). That's /?launch, which the server sends on to the room used
// last, as it does "/". None for a page without the animation.
function welcomePage(html) {
  const head = html.slice(0, Math.max(0, html.indexOf('</head>')))
  const htmlTag = /<html[^>]*>/.exec(head)?.[0]
  const bodyTag = /<body[^>]*>/.exec(html)?.[0]
  const sheets = head.match(/<link[^>]*rel="stylesheet"[^>]*>/g)
  const at = html.indexOf('data-testid="splash"')
  if (!htmlTag || !bodyTag || !sheets || at < 0) return null
  // The animation's element, to its own closing tag.
  const start = html.lastIndexOf('<div', at)
  const divs = /<(\/?)div\b[^>]*>/g
  divs.lastIndex = start
  let depth = 0
  let end = -1
  for (let tag = divs.exec(html); tag; tag = divs.exec(html)) {
    depth += tag[1] ? -1 : 1
    if (depth === 0) {
      end = divs.lastIndex
      break
    }
  }
  if (end < 0) return null
  const splash = html.slice(start, end).replace('class="splash"', 'class="splash splash--held"')
  const colours = head.match(/<meta[^>]*name="theme-color"[^>]*>/g) ?? []
  return '<!doctype html>' + htmlTag +
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>RecipeGo</title>' +
    colours.join('') + sheets.join('') + `<script>${WELCOME_SCRIPT}</script></head>` +
    bodyTag + splash + `<script>${GO_ON_SCRIPT}</script></body></html>`
}

// Going back from it to the page before may change only the address, and leave
// this one showing: the app puts the address of a page it's going to in place
// before it finds there's no signal, so the browser takes the two for one page.
// So it loads what's at the address it's given; and, once there's a signal
// again, what was asked for in the first place. The phone only says so when it
// had none at all: after a weak one it's this that finds out, or they press the
// button (opened from a home screen, there's none of the browser's). While a
// page is on its way, that one or a list tapped here, it's let be: asking anew
// would call it off, and one that's slow in coming would never be there.
const OFFLINE_SCRIPT = `let since = -Infinity
const onItsWay = () => performance.now() - since < 60_000
const again = () => { since = performance.now(); location.reload() }
for (const what of ['popstate', 'online']) addEventListener(what, again)
document.querySelector('button').onclick = again
addEventListener('click', (e) => { if (e.target.closest('a')) since = performance.now() })
addEventListener('pageshow', () => { since = -Infinity })
setInterval(() => document.hidden || onItsWay() || fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && !onItsWay() && again(), () => {}), 5000)`

async function offlinePage() {
  const links = []
  for (const { url } of await keptLists()) {
    const path = new URL(url).pathname
    const kept = await keptIn(PAGES, url)
    const html = kept ? await reading(kept.text(), '') : ''
    // The list's heading names it ("Southbay Kitchen — 购物清单"); its text is
    // already escaped, and with the tags gone holds no markup.
    const name = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]*>/g, '').trim() || path
    links.push(`<li><a href="${path}">${name}</a></li>`)
  }
  const lists = links.length
    ? `<p>可以打开这台手机上存着的购物清单 · Shopping lists kept on this phone:</p><ul>${links.join('')}</ul>`
    : '<p>这台手机上还没有存下购物清单。联网时打开一次购物清单，之后没网也能看。<br>No shopping list is kept on this phone yet: open one while online, and it will be here offline.</p>'
  return new Response(`<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RecipeGo</title>
<style>
  :root { color-scheme: light dark; --page: #f2f2f6; --ink: #111113; --card: #fff; --line: rgb(16 16 40 / 9%); }
  @media (prefers-color-scheme: dark) { :root { --page: #000000; --ink: #fff; --card: #1c1c1e; --line: rgb(84 84 90 / 50%); } }
  body { margin: 0; padding: 2rem 1rem; background: var(--page); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; }
  h1 { font-size: 1.5rem; line-height: 1.3; margin: 0 0 1rem; }
  ul { list-style: none; margin: 0; padding: 0 1rem; border-radius: 1.125rem; background: var(--card); }
  li + li { border-top: 1px solid var(--line); }
  a { display: flex; gap: .75rem; padding: .7rem 0; color: inherit; font-weight: 600; text-decoration: none; overflow-wrap: anywhere; }
  a::after { content: '›'; content: '›' / ''; margin-left: auto; }
  button { margin-top: 1.25rem; min-height: 2.75rem; padding: 0 1.25rem; border: 0; border-radius: 999px; background: var(--ink); color: var(--page); font: inherit; font-weight: 600; }
</style></head>
<body><h1>没有网络，或信号太弱 · Offline</h1>${lists}<button type="button">重试 · Try again</button><script>${OFFLINE_SCRIPT}</script></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
