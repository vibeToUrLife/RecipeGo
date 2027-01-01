# RecipeGo — Technical / Security Audit

> **Status, 27 Dec 2026.** Every finding below is fixed or settled. Each keeps its original
> analysis, headed by its current status; the table has a Status column. A second audit, of the
> whole app this time, is summed up in [§7](#7-second-audit-27-dec-2026). §1 has a toolchain run
> from 31 Oct, and §3's line references are from then too. File:line citations elsewhere are
> from the original audit, and several of the files they name have been rewritten since.

**Reviewer's framing:** read as if a technical interviewer is about to grill you on this repo.
Every claim below is from reading the actual source and running the toolchain — not from the
README or `CLAUDE.md`. File:line citations are exact.

- **Stack (verified from `package.json`):** Next.js `16.2.9` (Turbopack, App Router, uses the
  new `proxy.ts` middleware convention), React `19.2.4`, Supabase (`@supabase/ssr`,
  `@supabase/supabase-js`), Cheerio for scraping, Vitest.
- **Verified by running:** `npm ci` → `npm run lint`, `npm run test:run`, `npm run build`
  (actual output in §1). Plus an empirical SSRF-guard probe (§2, C1).

---

## TL;DR severity table

| # | Severity | Finding | Where (Aug 2026) | Status (27 Dec 2026) |
|---|----------|---------|------------------|----------------------|
| C1 | 🔴 Critical | SSRF: resolved IP never checked; redirects not re-validated | `url-guard.ts`, `fetch-html.ts:5`, `route.ts:72` | ✅ Fixed: resolved-IP check pinned to the socket; redirects followed by hand, each hop re-checked (`fetch-html.ts`) |
| H1 | 🟠 High | No response-size cap on fetched HTML → OOM DoS | `fetch-html.ts:16` | ✅ Fixed: 3 MiB streamed cap; a larger `Content-Length` refused up front (`fetch-html.ts`) |
| H2 | 🟠 High | No rate limit on the import endpoint (SSRF/DoS amplifier) | `route.ts` (whole handler) | ✅ Fixed: 10 imports a minute per user, counted in the database (`take_import_turn()`) |
| H3 | 🟠 High | Image upload: no server-side MIME/size validation; public bucket | `storage.sql:1`, `image-upload.tsx:30` | ✅ Fixed: bucket takes JPEG/PNG/WebP up to 5 MiB; extension from the MIME type |
| M1 | 🟡 Medium | Import tests mock the fetch → false confidence in "SSRF guard" | `route.test.ts:3`, `url-guard.test.ts` | ✅ Fixed: DNS→private, redirect→private and oversize tests (`fetch-html*.test.ts`) |
| M2 | 🟡 Medium | Realtime `setAuth` called once — token-refresh propagation unproven | `room-realtime.tsx:41` | ✅ Fixed: supabase-js re-auths the socket on token refresh, but not in a background tab, whose channel is now joined again (§3e) |
| M3 | 🟡 Medium | Build has a hard build-time dependency on Google Fonts | `layout.tsx:2,9` | ⏸ Kept, knowingly: it's the build that needs Google, never a visitor |
| M4 | 🟡 Medium | `npm run lint` fails (19 errors, 2 warnings) | multiple | ✅ Fixed: lint exits 0 |
| L1 | 🟢 Low | No CI (`.github/` absent) — nothing gates lint/test/build | repo root | ✅ Fixed: `ci.yml` runs lint, tests and build on every push |
| L2 | 🟢 Low | No `LICENSE` | repo root | ✅ Fixed: MIT `LICENSE` |
| L3 | 🟢 Low | No screenshots/demo in `README.md` | `README.md` | ✅ Fixed: a live-demo link and six screenshots |
| L4 | 🟢 Low | Default `create-next-app` boilerplate SVGs left in `public/` | `public/` | ✅ Fixed: gone; `public/` holds only the home-screen icons |
| L5 | 🟢 Low | `get_shareable_recipe` — broad `SECURITY DEFINER` read (any auth user, any recipe by UUID) | `share_recipe.sql:7` | ⏸ By design: unchanged |
| L6 | 🟢 Low | Dead code: `createAdminClient` defined but never called | `admin.ts:4` | ✅ Settled: in use, for notifications and for clearing out unused photos |
| L7 | 🟢 Low | All import failure modes collapse to one generic response | `route.ts:98` | ✅ Fixed: the form says whether the site refused, has no such page, can't be reached, or sent a file |
| L8 | 🟢 Low | `.gitignore` misses non-`.local` env files | `.gitignore` | ✅ Fixed: `.env*` ignored, `!.env.example` kept |
| L9 | 🟢 Low | pgTAP RLS/realtime DB tests never run (no CI, needs Docker) | `supabase/tests/*` | ✅ Fixed: CI's `database` job runs `supabase test db` on a fresh database |

> **Note on the SSRF blast radius:** the import endpoint **is** auth-gated (the `proxy.ts`
> matcher covers `/api/*`, and `middleware.ts:31` redirects unauthenticated users to `/login`),
> but **sign-up is open** (`login/actions.ts:17` `signup()` calls `supabase.auth.signUp`), so
> "authenticated" is a self-serve bar. C1 stays Critical. *(Oct 2026: still true of the gate
> and sign-up; C1 itself is fixed.)*

---

## 1. Verification — actual command output

### Re-run, 31 Oct 2026
- `npm run lint` → **passes** (exit 0, no problems).
- `npm run test:run` → **passes**: 47 files, 322 tests.
- `npm run build` → **passes** (with placeholder Supabase env vars; Google Fonts was reachable
  this time, see M3).

Everything below in §1 is the original August run, kept for the record.

Dependencies were **not** installed on checkout (`node_modules/` absent); ran `npm ci` first (exit 0).

### `npm run lint` → **FAILS** (exit code `1`)
```
✖ 21 problems (19 errors, 2 warnings)
```
- 19 × `@typescript-eslint/no-explicit-any`, concentrated in the recipe-parsing layer:
  `lib/recipe/normalize.ts` (6), `lib/recipe/extract-jsonld.ts` (4), `lib/recipe/find-recipe-node.ts` (2),
  `lib/data/rooms.ts` (3), `components/ui/button.tsx` (2).
- 2 × warnings incl. `react-hooks/set-state-in-effect` at `components/theme-toggle.tsx:14`.
- ⚠️ Earlier "exit 0" readings were `tail` masking the pipeline exit code; the unmasked
  `eslint` exit is **1**. A standard `lint`-gated CI would be red.

### `npm run test:run` → **PASSES**
```
Test Files  24 passed (24)
     Tests  128 passed (128)
  Duration  ~14s
```
Strong coverage of pure logic (units, scaling, ingredient parsing, merge, aisles, week math,
url-guard). Gaps discussed in M1.

### `npm run build` → **FAILS here** (build-time Google Fonts fetch blocked)
```
▲ Next.js 16.2.9 (Turbopack)
> Build error occurred
Error: Turbopack build failed with 2 errors:
  next/font: Failed to fetch `Fraunces` from Google Fonts.
  next/font: Failed to fetch `Inter`   from Google Fonts.
```
**Honest cause:** `layout.tsx:2,9-10` uses `next/font/google` (`Inter`, `Fraunces`), which
downloads font CSS from `fonts.googleapis.com` **at build time**. In this sandbox the egress
proxy returned `403 CONNECT` for `fonts.googleapis.com:443` (confirmed via
`$HTTPS_PROXY/__agentproxy/status` → `connect_rejected … fonts.googleapis.com:443`). On Vercel
or any machine with open egress, this build almost certainly succeeds — so this is **not** a
code defect. The *residual* finding is the build-time network dependency itself (see M3).

### Repo hygiene (verified)
- `.github/` → **absent** (no CI). · `LICENSE` → **absent**. · `README.md` → **no** image/screenshot refs.
- `public/` → only the stock `create-next-app` SVGs (`next.svg`, `vercel.svg`, `window.svg`,
  `globe.svg`, `file.svg`).
- Secrets: only `.env.example` is tracked; `.env`/`.env*.local` are git-ignored. Good.

---

## 2. Findings (critical → nice-to-have)

### 🔴 C1 — SSRF: the *resolved* IP is never validated, and redirects aren't re-checked
> **Status (Oct 2026): ✅ Fixed.** `fetch-html.ts` now fetches through an undici `Agent` whose
> `lookup` checks every address the host resolves to and pins the socket to it, so there's no
> window between check and connect. It follows redirects itself (`redirect: 'manual'`, at most
> 5), re-running the static guard on each `Location`, and each new hop goes through the same
> checked `lookup`. Tested in `fetch-html-dns.test.ts` and `fetch-html.test.ts`. *(Dec 2026:
> the guard now refuses every address set aside for something other than the public internet,
> not only the private ranges; see §7.)* The analysis below is the original.

**Current state**
- The guard is **string-only**. `lib/recipe/url-guard.ts` checks the URL's *literal* hostname
  against private ranges. Its own line 1 admits the gap:
  `// DNS-rebinding / redirect-to-private is a known residual risk not covered by this static check.`
- `lib/recipe/fetch-html.ts:5` does a plain `fetch(url, { redirect: 'follow' })` — **no** custom
  DNS `lookup`, **no** IP pinning, and it **follows redirects** without re-validating any hop.
- `app/api/import-recipe/route.ts:72` calls `isBlockedImportUrl(url)` **once**, on the original
  string, before the fetch. Nothing ever inspects the address the hostname resolves to.

**Proof (I ran it):**
```
isBlockedImportUrl('http://127.0.0.1.nip.io/')  ->  false   (hostname resolves to 127.0.0.1)
isBlockedImportUrl('http://foo.example/')        ->  false   (attacker points its A record anywhere)
```
So `http://169.254.169.254.nip.io/…` (or any attacker-owned domain whose A record is the cloud
metadata IP) sails through the guard and is then fetched server-side. (Credit where due: decimal
`http://2130706433`, hex `0x7f000001`, and octal `0177.0.0.1` are all normalized to `127.0.0.1`
by the WHATWG `URL` parser and **are** blocked — I verified. The IPv4-mapped-IPv6 handling is
also correct. The hole is specifically *DNS resolution* and *redirects*, not literal encodings.)

**Risk** — Two independent bypasses of the same guard:
1. **DNS → private IP:** a hostname that passes the static check but resolves to loopback /
   `10/8` / `172.16/12` / `192.168/16` / `169.254/16` / `::1` / `fc00::/7`.
2. **Redirect → private IP:** a benign public URL that `30x`-redirects to an internal target;
   `redirect: 'follow'` chases it with no re-check.

An authenticated user (sign-up is open) can make the server issue GET requests to internal
services: cloud metadata, internal admin panels/dashboards, databases on HTTP ports, and
port-scan the private network (blind, via latency/error-type differences). The `10s` timeout
(`fetch-html.ts:3`) and the `Content-Type: html` gate (`fetch-html.ts:15`) are **partial**
mitigations, not a fix: the request still fires (blind SSRF + side effects), and any internal
endpoint that returns `text/html` gets its `<title>`/`og:title`/`og:image` reflected straight
back to the attacker via `route.ts:89-95`. Relying on a content-type check for SSRF safety is
fragile; the correct control is resolved-IP blocking.

**Fix**
- Resolve the host yourself (`dns.lookup(host, { all: true })`); reject if **any** returned
  address is private/loopback/link-local/ULA. Then **pin** the socket to a validated IP via a
  custom `lookup` on an `undici.Agent` (`connect: { lookup }`) so there's no TOCTOU / rebinding
  window between check and connect.
- Set `redirect: 'manual'`, cap hops (e.g. ≤3), and re-run the full guard **and** the
  resolved-IP check on every `Location`. Keep the existing static guard as a cheap pre-filter.
- Add an allowlisted-scheme check at fetch time too (defence in depth).

**Effort:** **M** (~0.5–1 day incl. tests). The moving parts are DNS resolution + connection
pinning + a manual redirect loop; the logic itself is small.

---

### 🟠 H1 — No response-size limit → memory-exhaustion DoS
> **Status (Oct 2026): ✅ Fixed.** `fetch-html.ts` streams the body and stops at 3 MiB, and
> refuses a declared `Content-Length` over that before reading at all.

**Current state:** `lib/recipe/fetch-html.ts:16` — `return await res.text()` buffers the **entire**
body into memory with no byte cap and no `Content-Length` guard.

**Risk:** a target URL (attacker-controlled, or just a huge page) can return hundreds of MB / a
multi-GB stream inside the 10s window; the Node process OOMs. Amplified by the missing rate
limit (H2): one user, repeated calls, server down.

**Fix:** stream the body via `res.body.getReader()`, accumulate with a running byte counter, and
abort once a cap (~2–5 MB is plenty for recipe HTML) is exceeded. Reject early if
`Content-Length` already exceeds the cap.

**Effort:** **S** (~1–2 hrs).

---

### 🟠 H2 — No rate limiting on `/api/import-recipe`
> **Status (Dec 2026): ✅ Fixed.** `route.ts` allows each user 10 imports a minute, whichever of
> the app's servers they come to: the database counts them (`take_import_turn()`, in
> `20261227155000_small_limits.sql`). The first fix (Oct 2026) counted in each server's memory.

**Current state:** `app/api/import-recipe/route.ts` has no throttle; the only `limit`/`rate`
matches in the codebase are Supabase query `.limit()` calls (`lib/data/profile.ts`,
`lib/data/shopping.ts`), not request rate limiting.

**Risk:** this endpoint fetches arbitrary URLs and buffers responses. With no cap it's a free
SSRF-scanning / DoS-amplification / bandwidth-abuse primitive — spin it in a loop to port-scan
the internal network (with C1) or exhaust memory (with H1).

**Fix:** per-user (and per-IP) rate limit — e.g. a token bucket in Postgres/Upstash, or gate at
the edge. Even a crude in-memory limiter per user id is a meaningful first step for a portfolio.

**Effort:** **S–M** (~2–4 hrs depending on backing store).

---

### 🟠 H3 — Image upload: no server-side type/size validation; bucket is public
> **Status (Oct 2026): ✅ Fixed.** `20260727120000_storage_limits.sql` sets the bucket's
> `allowed_mime_types` to JPEG, PNG and WebP and its `file_size_limit` to 5 MiB, so Storage
> itself refuses anything else, and `image-upload.tsx` takes the extension from the MIME type,
> not the filename. The bucket is still public-read, by design.

**Current state**
- Upload is **client-direct to Supabase Storage** (`components/image-upload.tsx:32`,
  `'use client'`). The only type filter is `accept="image/*"` on the `<input>`
  (`image-upload.tsx:52`) — **client-side, trivially bypassed** by calling the Storage SDK
  directly with the browser's anon key + user JWT.
- The stored extension is taken from the attacker-controlled filename
  (`image-upload.tsx:30` `file.name.split('.').pop()`).
- The bucket is created **`public`** with **no `file_size_limit` and no `allowed_mime_types`**
  (`supabase/migrations/20260628073514_storage.sql:1-3`); read is world-open
  (`storage.sql:5-7` "Anyone can read recipe images").

**Risk**
- **Arbitrary file hosting on your storage domain:** any authenticated user can upload `.html`,
  `.svg`, executables — any MIME. Public-read means the object is served to anyone.
- **Stored XSS (scoped):** an uploaded `.svg`/`.html` served with its native content-type will
  execute JS **when opened directly**. It's on the `*.supabase.co` storage origin (not your app
  origin), so it can't read app cookies — but it's still a hosting/phishing vector and a bad look.
- **Storage abuse:** no size cap → unbounded uploads (cost, quota exhaustion).
- ✅ Good part: write RLS is correctly path-scoped to the owner's folder
  (`storage.sql:9-14`, `(storage.foldername(name))[1] = auth.uid()`), so users can't overwrite
  each other's objects.

**Fix**
- On the bucket, set `allowed_mime_types` (e.g. `image/jpeg,image/png,image/webp`) and a
  `file_size_limit` (e.g. 5 MB) — this is the **server-side** enforcement that actually matters.
- Derive the extension from the sniffed MIME, not the filename. Keep the client `accept` for UX.
- Consider a private bucket + signed URLs if images shouldn't be world-readable.

**Effort:** **S** (~1–2 hrs; mostly a migration + bucket config).

---

### 🟡 M1 — The "SSRF guard" test gives false confidence
> **Status (Oct 2026): ✅ Fixed.** `fetch-html-dns.test.ts` rejects a hostname resolving to a
> private IP without connecting; `fetch-html.test.ts` rejects a redirect to a private address,
> re-checking every hop, and aborts an oversize body.

**Current state:** `app/api/import-recipe/__tests__/route.test.ts:3-5` mocks `fetchHtml`
entirely, and the only SSRF-labelled assertion (`route.test.ts:21`) just checks that
`file://` returns 400. `url-guard.test.ts` covers the static cases well but has **zero** tests
for the actual attack vectors (DNS→private, redirect→private, size cap) — because the code
doesn't implement those defences.

**Risk:** the suite reads as "SSRF is handled" while the real vectors (C1) are untested and open.
An interviewer who reads the test names then the code will notice the mismatch.

**Fix:** after C1, add tests: a host resolving to `127.0.0.1` is rejected; a redirect to a
private IP is rejected mid-chain; an oversized body is aborted. Use a local HTTP server + a
stub resolver.

**Effort:** **S** (folds into C1/H1).

---

### 🟡 M2 — Realtime auth token is set once; refresh propagation is unverified
> **Status (Oct 2026): ✅ Answered in the code.** `room-realtime.tsx:81-94` records why the
> token is set once: supabase-js 2.108.2 re-auths the realtime socket itself on
> `TOKEN_REFRESHED` (its `onAuthStateChange` → `realtime.setAuth`), which is active because the
> ssr browser client uses the default auth.
>
> **Dec 2026: checked end to end, and half true.** With tokens that last 100 seconds, a page being
> looked at stayed live, but one in a background tab didn't: the SDK stops renewing the token
> there, and the server closes the channel for good. ✅ Fixed: it's joined again (§3e).

**Current state:** `components/room-realtime.tsx:41-43` calls `supabase.realtime.setAuth(access_token)`
exactly once, at subscribe time, using the session captured on mount.

**Risk:** Supabase access tokens expire (~1h). If the refreshed token isn't pushed to the
Realtime socket, RLS-filtered `postgres_changes` can silently stop being delivered on
long-lived tabs until a reload — the UI goes quietly stale. Recent `supabase-js` wires
`onAuthStateChange` → `realtime.setAuth()` automatically, so this **may** already be handled by
the SDK — but the component doesn't make it explicit, and you should be able to say which.

**Fix:** confirm the behaviour (leave a tab open past token expiry and mutate from another
client). If not automatic, subscribe to `supabase.auth.onAuthStateChange` and re-`setAuth` on
`TOKEN_REFRESHED`.

**Effort:** **S** (~1–2 hrs incl. the manual test). *This is exactly the kind of edge an
interviewer probes — see the Q&A in §4.*

---

### 🟡 M3 — Build depends on Google Fonts at build time (non-hermetic)
> **Status (Dec 2026): ⏸ Kept, knowingly.** `next/font/google` fetches the files while building
> and serves them from the app itself, so a visitor's browser never asks Google for anything (the
> fix below is wrong about that part). When Google can't be reached, a build fails and the last
> deployment stays up; running it again is all it takes. Keeping the files here instead means ten
> of them, one for each group of scripts, with a rule each, to be updated by hand.

**Current state:** `layout.tsx:2,9-10` pulls `Inter` + `Fraunces` via `next/font/google`, which
fetches from `fonts.googleapis.com` during `next build`. That's what broke the build in this
sandbox (§1).

**Risk:** any air-gapped / locked-down-CI / offline build fails identically. It also couples your
build to a third party's uptime.

**Fix:** self-host with `next/font/local` (download the `.woff2` once into `public`/`app`), or
ensure your CI allowlists `fonts.googleapis.com` + `fonts.gstatic.com`. Self-hosting makes builds
hermetic and also removes a Google round-trip at runtime.

**Effort:** **S** (~1–2 hrs).

---

### 🟡 M4 — Lint is red (19 errors, 2 warnings)
> **Status (Oct 2026): ✅ Fixed.** `npm run lint` exits 0 with no problems, and CI runs it on
> every push (L1).

**Current state:** see §1. Mostly `no-explicit-any` in the recipe-parsing layer + a
`set-state-in-effect` warning at `theme-toggle.tsx:14`.

**Risk:** a portfolio project whose own `lint` fails is a cheap ding. The `any`s in
`normalize.ts`/`extract-jsonld.ts`/`find-recipe-node.ts` are also where untrusted scraped
JSON-LD is handled — the spot you least want untyped.

**Fix:** type the JSON-LD parse path (a small `JsonLdNode`/`unknown`-narrowing shape), and move
`setMounted(true)` off the effect body (or accept the documented pattern and disable the rule
locally). Get `lint` to exit 0.

**Effort:** **S–M** (~2–4 hrs).

---

### 🟢 Low / nice-to-have
- **L1 — No CI (`.github/` absent).** Nothing runs `lint`/`test`/`build` on push, which is why
  M4 rotted unnoticed. Add a GitHub Actions workflow (`npm ci && npm run lint && npm run test:run
  && npm run build`). **Effort: S.** **Now: ✅ fixed** — `.github/workflows/ci.yml` runs exactly
  that on every push.
- **L2 — No `LICENSE`.** For a public portfolio repo, absence means "all rights reserved" by
  default and is ambiguous. Add MIT (or your choice). **Effort: XS.** **Now: ✅ fixed** — MIT.
- **L3 — No screenshots/demo in `README.md`.** Reviewers skim; a hero screenshot + a live demo
  link dramatically raises first impression. **Effort: S.** **Now: ✅ fixed** — the README
  has a live-demo link and six screenshots (`docs/screenshots/*.png`), taken of the app as it
  runs, with made-up recipes.
- **L4 — Boilerplate SVGs in `public/`** (`next.svg`, `vercel.svg`, `window.svg`, `globe.svg`,
  `file.svg`). Leftover `create-next-app` cruft reads as unfinished. Delete the unused ones.
  **Effort: XS.** **Now: ✅ fixed** — they're gone; `public/` holds only the home-screen app
  icons.
- **L5 — `get_shareable_recipe` is a broad `SECURITY DEFINER` read** (`share_recipe.sql:7-11`):
  any authenticated user can read *any* recipe's importable content by UUID, bypassing room RLS.
  It's a deliberate "anyone-with-the-link" capability (UUIDv4 = unguessable) and is nicely
  scoped (no `user_id`/`room_id` leaked) with `search_path = ''`. Defensible — just be ready to
  justify it out loud. **Effort: n/a (design note).** **Now: ⏸ unchanged**, by design.
- **L6 — Dead code:** `createAdminClient` (`utils/supabase/admin.ts:4`) is never called anywhere
  in `src/` (only referenced in `docs/`). Harmless — and it means the service-role key path is
  entirely unused — but delete it or wire it up. **Effort: XS.** **Now: ✅ settled** — it's
  wired up, for two things RLS keeps from everyone but their owner: the phones to notify
  (`lib/push/send.ts`), and taking photos no recipe uses any more out of storage
  (`lib/data/photos.ts`).
- **L7 — Undifferentiated import failures.** `route.ts:98-100` collapses every failure
  (404, timeout, non-HTML, JS-rendered SPA, paywall) into the same `needsManualEntry` 200; the
  client (`import-bar.tsx:22`) shows one generic toast. Functionally *correct* (it never breaks —
  it degrades to manual entry), but users can't tell "not a recipe page" from "site blocked us."
  Return a reason code for better UX. **Effort: S.** **Now: ✅ fixed** — a page that can't be
  had answers `needsManualEntry` with a `problem` (`refused`, `missing`, `unreachable`,
  `notAPage`), and the form says so in words.
- **L8 — `.gitignore` gap.** Ignores `.env` and `.env*.local` but not `.env.production` /
  `.env.development` (non-`.local`). Tighten to `.env*` (keeping `!.env.example`). **Effort: XS.**
  **Now: ✅ fixed** — exactly that.
- **L9 — DB tests never run.** `supabase/tests/realtime_publication.test.sql` (and the RLS pgTAP
  tests) require Docker/local Supabase and are "deferred to the owner" — with no CI they never
  execute. Wire `supabase test db` into CI, or at least run once and note it. **Effort: S.**
  **Now: ✅ fixed** — CI's `database` job starts a Supabase database with the CLI, applies every
  migration and runs `supabase test db`. Its first run caught seven checks in `rooms_rls` that
  could never pass: `throws_ok` given just a description, which pgTAP reads as the error message
  expected. The RLS was right all along; they now check for `42501` instead.

---

## 3. Realtime — the "walk me through your realtime" script

You asked to actually understand this, from scratch. Here's the whole flow in plain language,
then the exact interview answer.

### 3a. Which mechanism?
**`broadcast`, sent by the database itself, on private channels.** Mentally:

> Something in a room changes → a **trigger** on that table calls `realtime.send()`, which puts a
> message in `realtime.messages` → Supabase's Realtime server picks it up from Postgres's
> **Write-Ahead Log** → and pushes it over a **WebSocket** to everyone on that room's channel, who
> were each checked, **as they joined**, against a policy on `realtime.messages`.

The message says **that** something has changed, never what. The page then asks the server for
itself again.

**Until December it was `postgres_changes`**, where Realtime sends out the changed rows
themselves, each checked against the reader's `SELECT` policy. The catch, and the reason it went:
that check can't be made for a row that's gone. Supabase sends a `DELETE` to **every** subscriber
whose filter matches, with the row's `id` in it. So any account could hear that something had been
deleted somewhere, and by filtering on a guess (`name=eq.milk`) find out whether that was it. Tried
out and confirmed on a local Supabase; no setting closes it.

### 3b. The database's side (`migrations/20261227150000_tell_open_pages.sql`)
- **One channel for each room, `room:<id>`, and one for each person, `plan:<user id>`**, for their
  own plan and, since `20261229120000_own_list_live.sql`, their own shopping list.
- **Triggers** on `rooms`, `room_members`, `room_invites`, `recipes`, `shopping_list_items`,
  `room_pantry_items` and `meal_plan_entries`, all running `tell_open_pages()`. They run once for each **statement**, not
  each row, and look at the rows it changed (its transition tables) to see whose channels to tell:
  thirty items added at once are one message, and a recipe moved between rooms is one in each.
  A message leaves with the transaction that sent it: nothing is said of a change that's rolled
  back.
- **The policy "hear of changes"** on `realtime.messages`: a room's channel is for its members, a
  person's for them alone. There's no policy for sending, so no one but the database can.
- If telling the pages fails, the change is saved all the same.
- The rows aren't published any more: `20261227160000_stop_publishing_rows.sql` took the tables out
  of `supabase_realtime`, after the site had moved over, which is why it's a migration of its own.
- `supabase/tests/live_pages.test.sql` checks all of this, in CI too.

### 3c. The client flow (`components/room-realtime.tsx`, invisible `null`-rendering subscribers)
`RoomRealtime` is mounted by the layout of a room's pages, `OwnRealtime` by those of your own plan
and your own shopping list.
Both only name their channel; `refreshOnChange()` does the rest:
1. **Auth the socket:** `getSession()`, then `supabase.realtime.setAuth(access_token)`. The token is
   what the policy sees you by.
2. **Join** the one channel, with `private: true`: that's what makes Realtime ask the policy.
3. **React to a change:** every message just asks for a **debounced (300 ms)** refresh of the page: a
   server action that calls `refresh()` (`app/actions.ts`). It does **not** patch state
   client-side — it re-runs the server components, so the page re-renders from fresh DB reads.
   This is the key design choice: **"notify, then refetch,"** not "apply deltas."
4. **Catch up on what was missed:** on joining again after a drop, on coming back to the page after
   five seconds or more away, on coming back online, and when the first connection took that long.
5. **Join again when the server closes the channel:** see 3e.
6. **Cleanup on unmount:** clears its timers and listeners, and `supabase.removeChannel(channel)`.
   (If you skipped `removeChannel`, every navigation would leak a subscription.)

### 3d. Why it's secure (say this with confidence)
Two locks. **Who may listen** is one policy, checked when someone joins and again with each new
token: a non-member, a visitor, or someone who's been taken out of the room is refused the channel.
**What there is to hear** is nothing but "changed": what changed is read by the server, as you,
under the same RLS as any other page. So even someone taken out of a room a minute ago, whose
channel is still open, learns no more than that something went on there.

### 3e. Does state re-sync on reconnect, or go stale?
**Re-syncs** — by design (3c, step 4). While disconnected you miss messages, but the moment the
channel is joined again the page re-pulls current server state, so you converge.

The edge to know about is **the token running out** (after an hour; M2). In a tab you're looking at,
supabase-js renews it and passes it on to the socket. In one left in the background it doesn't, and
the server then closes the channel for good. The page caught up when you came back to it, but heard
nothing from then on, until December: now it joins again, with a new token.

### 3f. Tradeoffs to have ready
- **Refetch-the-page vs. granular updates:** simple and always-consistent (server is the single
  source of truth), at the cost of re-rendering more than strictly changed. Fine at this scale;
  you'd move to targeted cache updates only if bandwidth/re-render cost showed up.
- **300 ms debounce:** coalesces several changes in a row into one refresh.
- **Broadcast vs. `postgres_changes`:** a trigger on each table to look after, in exchange for
  outsiders hearing nothing, one message a change however many rows, and one membership check on
  joining in place of one for every row and every listener.

---

## 4. Anticipated grilling — quick answers to rehearse
*Answers as the code stands on 27 Dec 2026.*
- **"Is your URL import SSRF-safe?"** → "Yes, in layers: scheme and literal-IP checks first; then
  every address the host resolves to is checked inside the socket's `lookup`, and the connection
  is pinned to it, so `127.0.0.1.nip.io` or DNS rebinding is refused at connect time. Redirects
  are followed by hand, at most 5, each hop re-checked. And it's tested." (C1, M1)
- **"What stops a giant response from killing your server?"** → a streamed 3 MiB cap, with a
  larger declared `Content-Length` refused before reading (H1); the page is read tag by tag,
  never built into a tree, so a small page of deeply nested tags costs no more than a plain one
  (§7); plus 10 imports a minute per user (H2), counted in the database, since each serverless
  instance only knows of the imports that came to it.
- **"Can someone upload a non-image?"** → no: the bucket only takes JPEG, PNG and WebP up to
  5 MiB, enforced by Storage itself, and the extension comes from the MIME type (H3).
- **"Where does the service-role key live?"** → on the server, read in one file,
  `utils/supabase/admin.ts`, for two uses: `lib/push/send.ts` saves each phone's push
  subscription and reads those of the members to notify, and `lib/data/photos.ts` removes photos
  no recipe uses any more. The browser client only ever gets the anon key
  (`utils/supabase/client.ts`).
- **"What happens to a recipe's photos when it's deleted?"** → they go too, once the answer is on
  its way. The database says which files no recipe or step uses, anyone's (`unused_photos()`,
  for the service role alone), and Storage deletes them. The same goes for photos that were
  replaced, those of a deleted room, and, a week on, those uploaded for a recipe that was never
  saved.
- **"Walk me through your realtime."** → §3.
- **"What happens when the JWT expires on an open tab?"** → supabase-js renews it and re-auths the
  realtime socket (`TOKEN_REFRESHED`). Not in a tab in the background, though: there the server
  closes the channel, and the component joins it again with a new token (§3e).

---

## 5. What's already done well (defend these)
- **Auth boundary** via the Next 16 `proxy.ts` convention (`src/proxy.ts`) — you correctly used
  the renamed middleware API instead of legacy `middleware.ts`; it gates all non-public routes
  incl. the import API (`utils/supabase/middleware.ts`, which asks who it is before anything else).
- **Service-role key containment** — no `NEXT_PUBLIC_`, one file that reads it, and two uses:
  notifications, and clearing out unused photos.
- **RLS everywhere**, recursion-safe via `SECURITY DEFINER` helpers with `search_path = ''`; the
  realtime security model rests on it and holds.
- **Realtime lifecycle** — correct `removeChannel` cleanup, thoughtful reconnect catch-up.
- **Static SSRF pre-filter** is genuinely thorough (IPv4-mapped IPv6, decimal/hex/octal
  normalization, `.local`/`.internal`, `0.0.0.0`) — verified empirically, and now backed by the
  resolved-IP layer (C1).
- **Host-header hardening** on the internal-recipe shortcut (`route.ts` uses the proxy-set host, not
  the client `Host`).
- **2,672 passing tests** (128 at the audit) over the logic, the components, the server actions
  and the service worker, and 310 checks on a real database (who may do what, saves, limits,
  photos, realtime); clean separation of `lib/` helpers.
- **Graceful import degradation** — failures fall back to manual entry, saying why (L7), rather
  than erroring.

---

## 6. Recommended work order
Ordered by (risk reduction ÷ effort), interview-impact weighted.

**Progress, 27 Dec 2026:** all done but 6 (fonts), which was decided against: see M3.

1. ✅ **C1 — Fix the SSRF** (resolve-and-pin IP + manual redirect re-validation). *M.* The one
   finding that's genuinely dangerous **and** the one you'll be asked about. Do it first.
2. ✅ **H1 + H2 — Size cap + rate limit** on the import endpoint. *S each.* Small, and they close
   the DoS/amplification story you opened in C1. Bundle with C1.
3. ✅ **M1 — SSRF/size tests.** *S.* Lock the C1/H1 behaviour so it can't regress; turns a weakness
   into a "look, it's tested" talking point.
4. ✅ **H3 — Bucket `allowed_mime_types` + `file_size_limit`.** *S.* One migration, real hardening.
5. ✅ **M4 + L1 — Green the lint, add CI.** *S–M.* CI makes lint/test/build gate every push; a red
   `lint` on a portfolio repo is free points lost.
6. ⏸ **M3 — Self-host fonts** (`next/font/local`). *S.* Hermetic, reproducible builds.
7. ✅ **M2 — Verify realtime token refresh.** *S.* Cheap certainty on a likely interview question.
8. ✅ **Polish sweep — L2/L3/L4/L8** (LICENSE, README screenshots, delete boilerplate SVGs, tighten
   `.gitignore`). *XS–S.* First-impression multipliers.
9. ✅ **L5/L6/L7/L9** *(L5 kept by design.)* (document the share capability, drop dead admin
   client, per-reason import feedback, wire DB tests into CI). *XS–S.* Finishing touches.

---

## 7. Second audit, 27 Dec 2026

The whole app this time, not only what an interviewer would ask about. Each problem was made to
happen on a local copy first (the production build, a real Supabase database, a phone-sized
browser); what couldn't be made to happen isn't listed. Everything here is fixed, and has a test
unless it only shows on a real screen.

| Area | What was wrong | What it does now |
|---|---|---|
| **Access rules** | An owner could put anyone in their room, or hand it to them, unasked, and so send them notifications; every signed-in user could read every name and list every photo's address; an invite could be moved to another room; a visitor without an account could call the database's functions | Joining takes a yes; names show to people you share a room with; photos can't be listed; visitors get nothing (`20261227120000_access_fixes.sql`) |
| **New tables** | Since 30 October 2026 Supabase lets the app in at a new table only if the migration that makes it says so, and none did: wherever that's in force, a room's shopping list, ingredients and members pages failed | Every table says who may use it, and one that doesn't fails the database tests (`20261228133000_table_grants.sql`) |
| **Live sync** | Every account that asked was told of each deletion anywhere, and could find out by guessing what had been deleted; a page left in a background tab for over an hour stopped following along | Only a room's members hear that something in it has changed, and nobody hears what (§3); the page joins again |
| **Limits** | With a request made by hand, a member could put an endless amount or a text of megabytes in a room, and nobody in it could open the page any more; every member could read the addresses of people invited; imports were counted by each server for itself | The database refuses them, whatever they come from; only the owner sees an invite; it counts the imports too (`20261227155000_small_limits.sql`) |
| **Saving** | A recipe was saved one request at a time: a connection lost half-way left it without ingredients, and of two people saving at once, one lost their changes. The same went for adding to the shopping list and finishing a shop | One database function each, all or nothing; whoever saves second is told (`20261227130000_atomic_saves.sql`) |
| **Import** | A 22 KB page of nested tags could take the server down; some reserved addresses passed the guard; many real pages came out wrong (their markup, amounts, times, encodings) | Read tag by tag, with a cap on every part; only public addresses; rebuilt around how sites really write recipes (`html.ts`, `json-ld.ts`, `normalize.ts`, `parse-ingredient.ts`, `url-guard.ts`) |
| **Import, pages without recipe data** | A page that only shows its recipe to readers gave nothing but a title | Read from its older markup (`microdata.ts`), or from its text by its headings and amounts, in English, Chinese and Malay (`written.ts`); the form then says to check it against the page |
| **What's typed** | Lost when a save, an invite or an item was refused or found no signal, when an import came in over it, or when a new version went out | Stays in its box, a recipe's even over a reload; an import asks first |
| **Signing in** | Didn't come back to the page asked for; an outage of the sign-in service signed people out; signing out did so on every device | Comes back; an outage asks to try again; signs out this browser |
| **Email and passwords** | Whoever forgot their password was locked out for good; when no email could be sent, signing up didn't say so. That's how it is for anyone outside the project until it's given a mail server of its own | A link by email sets a new password, in whichever browser it's opened, also after a phone has loaded the page anew; the form says what's the matter and what else they can do, and SETUP.md how to set up email |
| **No signal** | Unlocking the phone, or someone else's change, replaced the plan with the offline page; a failed load overwrote the list kept for the shop; many buttons failed without a word; a tick waiting for a signal went out as whoever signed in next on that phone, and was lost | The page stays; the kept list too; every button says when it failed; a tick waits for whoever made it |
| **Dates** | "Today" and "this week" went by the server's clock: last week's plan until 8 on a Monday morning in Malaysia | By the clock where the person is |
| **On a phone** | Pop-ups taller than the screen lost their buttons; long names widened pages; the Back button did nothing on a page opened by itself; "Spin again" couldn't be tapped at some angles | All reachable |
| **Photos** | A recipe's photos stayed in storage, open to whoever had their address, when it or its room was deleted, when they were replaced, and when the recipe was never saved | Gone once no recipe uses them (`20261227140000_unused_photos.sql`, `photos.ts`) |
| **Colours** | Text too faint to read: cream on the green buttons (3.5:1), on the banners (down to 2.4) and white on the wheel (2.6); errors and toasts; a count that was black on black in the dark theme | At least 4.5:1 in both themes, which `colours.test.ts` checks |
| **Smaller** | The aisle went by any part of a name (eggplant was eggs) and never by a Chinese one; changes at the same moment notified twice; a recipe's link showed "not found" to whoever it was sent to; deleting a recipe didn't ask; a recipe typed in by hand was saved as if for one; three meals' thirds of an onion made 0.99 | Fixed |

Left as they are, knowingly:
- The photo bucket is public (H3): the photo of a recipe there is shows to whoever has its
  address, which can't be guessed or listed any more. One that has been deleted may still come
  from a cache for some hours.
- A meal ticked as eaten is faded to 30%, less than small text should have: that's what tells it
  from the rest at a glance.

---

## 8. Random testing, 28 and 29 Dec 2026

Everything §7 changed, and what was added after it (invitations by link, shared ingredients,
pasted recipes, filters, the bar at the foot of a phone's screen), put through what nobody thinks
to try. Made-up input for whatever works something out, in the hundreds of thousands. Random
operations on the database, as each kind of person who could make one, and many at the same
moment. Random taps, typing and drags in a real browser, from a small phone to a computer, in both
languages, alone and three people at once. And all that again on a signal that's slow, breaks off
half way, loses answers or lets nothing through, and on a server that keeps failing. Every page and
dialog was measured on screens from 280 to 1,920 px, light and dark, with ordinary names and with
the longest there can be. This is what it found; all of it is fixed, with a test unless it only
shows on a real screen.

| Area | What was wrong | What it does now |
|---|---|---|
| **Ticks in the shop** | Ticks made in a hurry on a weak signal were lost when the app was closed right after; one still on its way could undo a newer one made with no signal | Kept on the phone until the server has them; an item's last tick is the one that counts (`offline-list.ts`) |
| **The shopping list** | An item just added couldn't be ticked, changed or taken off until the server had answered; very little of something was put down as 0 | It has its id from the start (`20261228150000_item_ids.sql`); never less than 0.01 |
| **A weak signal** | Where the phone says it's connected and nothing gets through, the list kept for that was never shown; a page the signal went in the middle of stood there half drawn, or blank, and one of the app's files that didn't come left the page dead; a change whose answer was lost was said to have failed, when it had been saved | The kept list after a few seconds, and at once from then on; the page loads again, wherever it broke off, as soon as that helps; it's brought up to date with what the server has (`public/sw.js`, `missing-files.ts`, `catch-up.ts`) |
| **Blank pages** | A link tapped while Next.js was still fetching its page ahead waited for that. If it failed, the page was blank, for good; if it hung, none opened | The tap calls that off, and the page is asked for anew; any that's blank all the same is loaded again (`fetched-ahead.ts`, `never-blank.tsx`) |
| **A full phone** | Where the phone's storage was full, or couldn't be read, the app didn't open at all, even with a good signal | It opens as if nothing were kept there (`public/sw.js`) |
| **Leaving in a hurry** | A recipe's heart pressed just before going to another page wasn't saved, and "Something went wrong" was said there. Next.js hands what's to be saved on to a page that can do it, `/`, and that sent it on to the room used last | Only visits are sent on from there (`src/utils/supabase/middleware.ts`) |
| **Dragging a meal** | Pressed on a page still gliding from a swipe, the meal couldn't be taken anywhere: the page went along with the finger | The page is held meanwhile (`use-carry.ts`) |
| **Dates** | Phones differ in how they write "Mon 28 Dec". Where that wasn't how the server does, the browser threw the plan away and drew it again | Written by the app itself (`week.ts`) |
| **Long names** | On a computer, a room's name of some 22 letters or more pushed the app's own out of the header; an ingredient of one long word made its page wider than the phone; and a screen of 280 px left the names on the shopping list 40 of them | It's cut short there and whole in the menu it opens; ingredients wrap; the − and + make way |
| **Pasted recipes** | 100,000 blank lines, or punctuation marks, held the page up for a long time; headings with nothing under them passed for a recipe | Read in no time; that's no recipe |
| **Smaller** | "Try again" on the error page did nothing; the wheel made the page wider while turning; the smallest buttons were hard to hit; "Baker'S Yeast"; cooking mode's ingredients weren't a dialog to a screen reader, and the headings on the members' page skipped a level; the plan was printed with the grips for dragging on it, and long names cut off | Fixed |

A second round, from other sides: the app updated while phones have it open, two windows of one
person, a phone whose clock is wrong, hundreds of pages without closing it, thousands of nonsense
and hostile requests straight to the server, Chinese input methods, older iPhones, and the newest
code read by eyes that hadn't seen it. The server gave nothing away and stayed up, and the app got
no slower. These were wrong:

| Area | What was wrong | What it does now |
|---|---|---|
| **On to another page** | On a slow signal, a page tapped after a tick, or after anything else that's saved, opened only once that had been answered: React holds back whatever else comes in meanwhile | It opens at once, and what was pressed is saved all the same (`use-request.ts`) |
| **A planned meal's recipe** | While it was open on the plan, the phone asked the server for it some 40 times a second | Once (`i18n-provider.tsx`) |
| **Pop-ups** | On a slow signal, the answer to one dish closed the pop-up already open for the next, with what was typed in it. So did someone else in the room moving the meal that was being changed | An answer only closes the one it was asked from; a meal's pop-up stays through what others do (`edit-meal-dialog.tsx`) |
| **An update of the app** | Whatever was pressed on a page still open from before it was lost without a word, once every two weeks or so | Ticks and recipes being typed were safe already; for the rest it says so (`recover.ts`) |
| **Writing a recipe** | Accepting an invitation above the form threw the recipe away. Return after the title saved it as it stood. One never saved took the place of a shared one being copied. An import still under way said it had failed, on another page | The invitation waits; Return goes on to the next box; a copy keeps its own; nothing is said |
| **The plan** | "26" typed as the year sent the meal to the year 26. Another first day of the week could put today out of view. "Random fill", left open while the week changed, failed. Dishes added in one go could change places | A day from 2000 to 2099; the same days stay in view; it starts anew with the week; they keep their order |
| **Cooking two dishes** | Cooking mode kept the place in one recipe only | One for each, for the evening (`cooking-place.ts`) |
| **Back** | From a room to your own recipes, it led to the room again if anything had been changed there | To your own (`remember-collection.tsx`) |
| **Photos** | On an older iPhone, a big photo went up as it was, or not at all | It's made smaller there too (`image-upload.tsx`) |
| **The page for no signal** | It tried again every five seconds, and called off its own last try each time: on a weak signal the page never came. A list tapped there opened no sooner | It leaves a page that's on its way alone for a minute; a list kept on the phone opens at once (`public/sw.js`) |
| **The copy for the shop** | What was added at home just before the phone went into the pocket wasn't in it. After an update of the app it could lose its files, and opened bare. Signed out with no signal, the lists could still be opened | Taken when the list is left or the phone put away; the old one stays until the new one is whole; signing out takes them away at once (`offline-list.ts`, `public/sw.js`) |
| **"Done shopping"** | Pressed right after an untick, it took that item away too; with its answer lost, it was said to have failed | It waits for the ticks before it, and shows what the server has (`shopping-list-view.tsx`) |
| **Two devices** | Your own shopping list, open on two of them, showed what was done on the other only after leaving it and coming back. After an error of the server's, live updates stopped | Within a second, as in rooms; it joins again (`20261229120000_own_list_live.sql`, `room-realtime.tsx`) |
| **The error page** | It loaded the page twice, or stood there in one colour for good | Once, and after half a minute it says what's wrong (`use-recovery.ts`) |
| **A recipe from a link, on a page without recipe data** | Steps with a title over each of them were lost, and so was all of a page after a small icon with a style of its own, and a method that starts further down | They're read (`written.ts`, `html.ts`) |
| **A pasted recipe** | The main ingredients were lost where only the sauce had a heading, or one the app doesn't know. So were a short line under a numbered step, what's to be done before the rest, and the second of the notes, all without a word. Of 20,000 messages put together at random, 9,000 had something missing or in the wrong place | None of 60,000: everything said is somewhere in the recipe, and the ingredients are the right ones (`pasted.ts`, `told.ts`) |
| **Amounts** | Those of 鸡蛋（2个，打散）, 洋葱半个，切丝, 土豆 2个 切块 and "Eggs - 4" weren't read, so they weren't added up or scaled. An ingredient of two parts of a recipe could be dropped from the second | They're read; one is only dropped where all of the list is there twice (`parse-ingredient.ts`, `normalize.ts`) |
| **Taken out of a room** | Someone who kept on opening the invite link at the very moment they were taken out was back in | They stay out (`20261229130000_link_race.sql`) |

Left as they are, knowingly:
- An item whose adding was saved but whose answer was lost, added again by hand, counts twice.
- Of two people who press "Copy last week" or "Random fill" within a tenth of a second, both get
  their meals in. Undo takes one's away again.
- Several things pressed in the very moment the browser itself leaves the app: those still waiting
  their turn go with it.
- A message at the foot of the screen covers what's under it for the four seconds it's there.
- Of a shopping list with more than a thousand items, the first thousand are shown.
- Of a few ways to write an ingredient the amount isn't read (Butter 100g softened, 1 (14 oz) can
  tomatoes, 番茄 2个 大的). All of it stays in the name, to be put right before saving.

---

## 9. The screens gone over, 1 Jan 2027

Eight things about using the app on a phone were changed, and then tested the same way as in §8:
random people writing recipes, planning, shopping and cooking, read by three reviewers who hadn't
seen the code, on every size of screen from 280 px up, with letters up to twice their usual size,
with no signal, with two windows of one person, and with the version before it still open while the
new one went out. Real presses were made in WebKit too, which is what an iPhone has.

| Area | How it was | How it is |
|---|---|---|
| **Writing a recipe** | Gone without a word when you went back half way. Three boxes for each ingredient, with eight more before the first of them | Kept as a draft on the phone, one for each recipe, till it's saved (`drafts.ts`, `use-draft.ts`). One line, "chicken breast 200g", told apart by the app (`ingredient-text.ts`); what's seldom used is folded away, and Save is always in sight |
| **A recipe's page** | It couldn't be put on the plan, nor cooked from there; small letters | Both can. Cooking done, the meal is ticked on the plan. Printing, changing and deleting are in the ⋯ menu |
| **The plan** | Some three screens long on a phone | A timetable: seven days by three meals on one screen |
| **The start** | "14 saved recipes" | Today's meals, each a tap away from cooking. A recipe without a photo has a picture of its kind of dish |
| **The shopping list** | Ticked items stayed where they were | They go to the foot of the list, a moment after the last tick, and never from under a finger (`use-sunk.ts`) |
| **Buttons** | 24 to 36 px high | At least 44, or as much to tap, everywhere on a phone |
| **Changing room** | Led to the room's recipes, from wherever you were | Stays on the list, the plan or the ingredients |
| **Someone new** | An empty page | A few sample recipes with one tap, and as easily gone again |

What testing them turned up, in them and in what was there before; all of it is fixed:

| Area | What was wrong | What it does now |
|---|---|---|
| **Tapping twice** | The second of two quick taps landed on whatever had come up under the finger: a dish on the plan opened and was ticked, or the last step's "Next" finished the cooking | It's taken for what it is (`double-taps.tsx`) |
| **Two drafts** | A recipe begun in two windows, or one changed by someone else since, wrote over the other | The older one is kept, and can be opened from the form |
| **No answer** | Where the answer to adding something was lost, it said that it had failed, though it had been saved | It says that it isn't sure, and shows what the server has |
| **Amounts** | 一百五十克, 三分之二杯 and 十二个 weren't read, in pasted recipes and links either; 番茄 3,4个 was 3.4 tomatoes, and 7喜 seven of something | They're read (`parse-ingredient.ts`); a number that's part of a name stays in it |
| **Big letters** | On a narrow phone with its letters set large, some thirty places went past the edge of the screen, or lay over each other | Gaps stay as they are and leave the room to the letters, and buttons go onto a second line (`globals.css`, `button.tsx`) |
| **A planned recipe** | On a weak signal, a meal's ✓ tapped while its recipe was still on its way waited for that, and was lost if the page was left | The two don't wait for each other (`/api/planned-recipe`, which only gives a recipe to who may see it) |
| **From page to page on a weak signal** | A page that failed took the place of the one tapped after it: the plan, then the list, and seconds later the plan after all. Right after a tick no other page opened at all until the answer to it was in, and when that failed, what was on the screen gave way to "no signal" | The last tap counts, and a page on the screen stays there while it's asked for again (`whole-page.ts`). One that waits in vain for part of another is loaded whole |
| **Notices** | One tapped with a finger, "Added to shopping list" say, never went away again, and lay over the row beneath it | It goes at a tap; one with a button on it, when its time is up (`sonner.tsx`) |

And reported from a phone right after:

| Area | What was wrong | What it does now |
|---|---|---|
| **The plan opened on next week** | Time after time: it remembered the week last looked at, for a week | It opens on this one. Another week is there by its arrows, a link to it, or Back; changing room keeps to it (`week.ts`, `nav-pages.ts`) |
| **The screen went black on the way there** | The jump to the week remembered was made by the plan's own page, with `redirect()`. Under a loading screen, Next.js shows nothing at all from then until the next page is there: some 0.4 s. The same for an invite link to a room they're in already | No page does that any more: one leads on to another with its loading screen up (`go-on.tsx`) |
| **A loading screen in dark mode** | Next to black as well, and the app's name and the buttons beside it went grey with every page | The header stays as it is, and the shapes can be seen (`header-bar.tsx`, `skeletons.tsx`) |
| **The wheel, with many recipes** | Each recipe had a slice of its own: with some dozens of them nobody could read it, and all it did was turn | Three cards, face down, of which they turn one over, as easy to see with 300 recipes as with five. What's been turned over is dealt again last (`recipe-draw.tsx`, `deal.ts`) |
| **Back from a recipe that was drawn**, or picked for what's at home | The arrow led to the list of recipes, and the draw was lost | It leads back to where the recipe was opened from, which is as they left it (`back-button.tsx`, `gone-back.ts`) |

---
*The first audit was read-only: it wrote this report and changed nothing else.*
