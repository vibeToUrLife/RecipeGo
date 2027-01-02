# RecipeGo

[![CI](https://github.com/vibeToUrLife/RecipeGo/actions/workflows/ci.yml/badge.svg)](https://github.com/vibeToUrLife/RecipeGo/actions/workflows/ci.yml)

**[Live demo →](https://recipego-five.vercel.app)**

## What it is

RecipeGo is a multi-user recipe management app where every cook has their own private library. You can add recipes by hand or import them directly from any food blog URL — the app fetches the page, parses the ingredients and steps, and pre-fills the form so you only need to review and save. Typed by hand, an ingredient is one line, "chicken breast 200g", and its amount is found in it; what's been typed is kept as a draft till it's saved, whatever happens to the page. A recipe someone sent on WhatsApp, a post, or the words copied out of a photo of a cookbook can be pasted in whole, and is read the same way. To find one again, search by its name or an ingredient, or show just your favourites, the quick ones, or one kind of dish (soups, meat, vegetables…), which the app tells from the recipe and you can correct. A built-in serving scaler adjusts every quantity when you change the number of portions. When you add recipes to your shopping list, RecipeGo merges shared ingredients across dishes (so two recipes each calling for garlic appear as one line with the combined amount) and groups everything by supermarket aisle so you can move through the store in order. It keeps working in a shop with no signal: ticks wait on your phone and are sent once you're back online, and a list you've opened before opens again offline. What you have at home is kept under **Ingredients**: pick one thing there and see at once what you can cook with it and what's still missing, which one tap puts on the shopping list. It keeps itself up to date for the most part: what you've shopped for goes in by itself, and when you tick off a meal it asks what's used up. It knows a food by its other names ("onion, diced" is an onion, 番茄 is 西红柿), takes salt, oil and other staples as there, and marks what you have on recipes and on the list, so nobody buys it twice; a room's members share one such list. In a shared room, everyone else can be told on their phone when someone changes the meal plan or the shopping list. A weekly **meal planner** lets you drop recipes into Breakfast / Lunch / Dinner slots for each day, set how many people each meal is for, or have the week filled at random (so many dishes a meal, for the meals and days you pick, from all your recipes or just some of them, with those that use up what's at home first if you like, topping up only what's short and avoiding what was on the plan in the last three weeks), and then build the whole week's shopping list in one tap; a whole week fits on a phone's screen, with today's row standing out, and today's meals are at the top of your recipes too, a tap away from cooking — works for your personal recipes and inside shared Rooms. When it's time to actually cook, **cook mode** takes over the screen: one step at a time in large type, a tickable ingredient list scaled to your chosen servings, arrow-key and big-button navigation, and the screen held awake so it never dims mid-recipe; when it's done, the meal is ticked off on the plan. On a phone, add it to your home screen (Share → Add to Home Screen) and it opens full screen like an app, with its own icon. The interface is black, white and greys alone, light or dark as your phone is set, for the colour to come from the food: a dish's photo is as large as there's room for, with its name written on it.

## Screenshots

|  |  |
|---|---|
| **Recipe library** <br> ![Recipe library](docs/screenshots/library-desktop.png) | **Recipe detail &amp; serving scaler** <br> ![Recipe detail](docs/screenshots/recipe-detail-desktop.png) |
| **Import from a link or a pasted text** <br> ![Import from a link or a pasted text](docs/screenshots/import-desktop.png) | **Weekly meal planner** <br> ![Weekly meal planner](docs/screenshots/meal-planner-desktop.png) |
| **Shopping list — merged &amp; aisle-grouped** <br> <img src="docs/screenshots/shopping-list-mobile.png" alt="Shopping list" width="185"> | **Live room sync**, on two phones <br> <img src="docs/screenshots/room-sync-mobile.png" alt="The same list, ticked alike, on two phones" width="384"> |

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript, `src/` directory) |
| Auth & Database | Supabase — Postgres, Row-Level Security, Supabase Auth, Supabase Storage |
| Auth adapter | `@supabase/ssr` (cookie-based sessions, works in Server Components and Route Handlers) |
| Styling | Tailwind CSS v4 (CSS-first config — no `tailwind.config.js`) + shadcn/ui |
| URL import | `htmlparser2` reads the page in `/api/import-recipe`: its recipe data (JSON-LD, microdata), or, where it has none, its text; `undici` fetches it, from public addresses only |
| Pasted recipes | Read by rules in `src/lib/recipe/pasted.ts`, in English, Chinese or Malay; no outside service sees them |
| Request interceptor | `src/proxy.ts` (Next.js 16 renamed `middleware.ts` → `proxy.ts`) |
| Tests | Vitest (unit + route handler tests); `supabase test db` for pgTAP RLS tests |
| DB migrations | Versioned SQL files in `supabase/migrations/` (profiles, recipes, storage, rooms, meal planner, live pages, and more) |

---

## Prerequisites

- **Node.js 24** — [nodejs.org](https://nodejs.org)
- **A free Supabase project** — [supabase.com](https://supabase.com). The free tier is sufficient for local development and small deployments.
- **Docker Desktop** _(optional)_ — only required if you want to run the pgTAP database-level RLS tests locally with `npm run test:db`. Not needed for regular development or deployment.

---

## Local setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the example file:

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in the three values. You find all three in your Supabase dashboard under **Project Settings → API**:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | "Project URL" — looks like `https://abcdefghijklm.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | "anon / public" key under "Project API keys" |
| `SUPABASE_SERVICE_ROLE_KEY` | "service_role / secret" key under "Project API keys" |

> **Security note:** `SUPABASE_SERVICE_ROLE_KEY` bypasses Row-Level Security. Never expose it to the browser and never prefix it with `NEXT_PUBLIC_`. It is used only on the server, for notifications and to delete photos no recipe uses any more.

Notifications also need a VAPID key pair (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and optionally `VAPID_SUBJECT`): see [SETUP.md, "Optional: Notifications"](SETUP.md#11-optional-notifications). Without them the app works as before, just without notifications.

### 3. Link your Supabase project and apply migrations

The database schema lives in versioned migration files under `supabase/migrations/`. Apply them to your hosted Supabase project:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

Your project ref is the subdomain part of your Supabase URL — if your URL is `https://abcdefghijklm.supabase.co`, the ref is `abcdefghijklm`.

`npx supabase db push` applies every migration in order (profiles, recipes, shopping list, storage, rooms, meal planner, live pages, and more). You only need to run this once per environment, or again when new migrations are added.

### 4. Start the development server

```bash
npm run dev
```

The app is now available at [http://localhost:3000](http://localhost:3000).

---

## Enable Google sign-in

Google OAuth is optional — the app also supports email/password sign-in. To add Google:

1. **Create OAuth credentials in Google Cloud Console.**
   - Go to [console.cloud.google.com](https://console.cloud.google.com) → APIs & Services → Credentials → Create credentials → OAuth 2.0 Client ID.
   - Application type: Web application.
   - Authorised redirect URIs: add `https://<your-supabase-project-ref>.supabase.co/auth/v1/callback`.
   - Note the **Client ID** and **Client Secret**.

2. **Enable Google in the Supabase dashboard.**
   - Go to **Authentication → Providers → Google**.
   - Toggle Google on, paste your Client ID and Client Secret, and save.

3. **Configure the allowed redirect URLs.**
   - Go to **Authentication → URL Configuration**.
   - Under **Redirect URLs**, add:
     - `http://localhost:3000/auth/callback` (for local development)
     - `https://<your-production-domain>/auth/callback` (for the deployed app)
   - Set the **Site URL** to your production domain (e.g. `https://recipego.vercel.app`).

---

## Emails

By default, Supabase sends a confirmation email on sign-up. The confirmation link routes through `/auth/callback`, which exchanges the token for a session and redirects the user into the app.

**Forgot your password?** on the login page sends a link too. It leads through `/auth/callback` to `/login/new-password`, and works once, in any browser, not only the one it was asked for in. The page it opens can be loaded anew for an hour.

Supabase's own mail service only writes to the project's members, a couple of times an hour. Before sharing the app, have it send through one of your own: see [SETUP.md](SETUP.md#before-you-share-it-email).

If you want to skip confirming during local development, you can disable it in **Authentication → Email** in the Supabase dashboard (toggle off "Confirm email"). Re-enable it before deploying to production.

---

## Tests

### Logic and route handler tests (Vitest)

```bash
npm run test:run
```

This runs the tests of the business logic (serving scaler, fraction formatting, aisle grouping, ingredient merging, unit conversion, reading recipes from web pages), the UI components, the server actions and the route handlers. No network or database connection is required.

### Database RLS tests (pgTAP)

```bash
npm run test:db
```

This runs pgTAP tests that verify Row-Level Security policies at the Postgres level. It requires:
- **Docker Desktop** running
- A local Supabase instance started first: `npx supabase start` (first run pulls Docker images, which takes a few minutes)

CI runs them too, on every push, against a fresh database with every migration applied.

---

## Security

The project was security-audited; the original findings are in
[`AUDIT.md`](AUDIT.md). The main issue was an SSRF weakness in the URL-import
endpoint (`/api/import-recipe`): the target host was validated only as a string,
so a hostname that resolved to a private address (loopback, link-local, or the
cloud-metadata IP) — or a redirect to one — could make the server reach internal
services. It is fixed by resolving the host and rejecting
private/loopback/link-local/ULA addresses, pinning the socket to the validated IP
(closing the DNS-rebinding gap), and re-validating every redirect hop. The import
response is size-capped and the endpoint is rate-limited per user. Other audited
items (server-side image-upload limits, lint, CI) were addressed on the same
branch — see the commit history.

---

## Deploy to Vercel

### 1. Push to GitHub

Commit your code and push to a GitHub repository.

### 2. Import into Vercel

- Go to [vercel.com](https://vercel.com) → Add New → Project → import your GitHub repository.
- Vercel detects Next.js automatically — no build settings need changing.

### 3. Set environment variables

In the Vercel project settings under **Environment Variables**, add all three variables from `.env.example`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Use the same values as your `.env.local`. For notifications, add the VAPID keys too (see [SETUP.md](SETUP.md#11-optional-notifications)), then redeploy.

### 4. Deploy

Click **Deploy**. Vercel builds the app and assigns a domain like `https://recipego.vercel.app`.

Database migrations can deploy themselves too, from CI: see [SETUP.md, "Optional: deploy database changes automatically"](SETUP.md#optional-deploy-database-changes-automatically).

### 5. Update Supabase redirect allowlist

After the deploy, go back to the Supabase dashboard → **Authentication → URL Configuration**:

- Add `https://<your-vercel-domain>/auth/callback` to the Redirect URLs list.
- Update the **Site URL** to `https://<your-vercel-domain>`.

If you are using a custom domain, substitute that for the Vercel-assigned domain.

---

## End-to-end smoke checklist

Run through this checklist after your first deployment (or after any migration change) to confirm everything is wired together correctly.

- [ ] **Sign up** with a new email address. After clicking the confirmation link you are redirected to the home page and a row appears in the `profiles` table in your Supabase dashboard.
- [ ] **Start with something.** Signed in for the first time, tap "Add sample recipes" on the empty page → a few recipes with ingredients and steps are there, in the language the app is in. "Undo" in the message takes them away again.
- [ ] **Add a recipe manually.** Click "Add recipe", type a title, then "chicken breast 200g" as an ingredient and press Return → the amount stands beside the name, and the cursor is in the next row. Add the steps and save ("Save" is always in sight at the foot) → the recipe appears in your library. Click it to open it. On a phone, "＋ Add ingredient" and "＋ Add step" bring up the keyboard by themselves, with the cursor in the new row. Times, the category and the description are under "More".
- [ ] **Leave a recipe half written.** Type a title and a few ingredients, then go to another page, or close the app → back on "Add recipe", all of it is there, under a note that it isn't saved yet. "Start over" asks first, and then empties the form. The same goes for changes to a recipe there already.
- [ ] **Forget your password.** On the login page, enter your email and press "Forgot your password?" → an email arrives. Open its link in another browser and set a new password → you're in there, and anywhere else you were signed in is logged out.
- [ ] **Import a recipe from a URL.** Click "Add a recipe", paste a link from a popular food blog (e.g. seriouseats.com or budgetbytes.com) under "Import a recipe", click Import → the form is pre-filled with the parsed ingredients and steps. Review and save.
- [ ] **Import a recipe from text.** Copy a recipe someone sent you, or the words in a photo of a cookbook (on an iPhone, press and hold them), paste it in the same box and click Import → the title, the ingredients with their amounts and the steps are in the form, under a note to check them. Paste something that isn't a recipe → it says it couldn't find one, and the form stays as it was.
- [ ] **Change a recipe's photo.** On a recipe's edit page, upload a tall phone photo → "Photo saved" appears; leave without pressing Save → the recipe page shows the new photo whole, top to bottom, not a strip cut from its middle.
- [ ] **Find a recipe.** On the recipe list, tap the heart on two recipes, then "Favourites" → only those two are left. Take one's heart off → it goes from the list, and "Undo" in the message puts it back. Tap "Favourites" again, then "Soups" → only the soups. Open one and go back → still only the soups, scrolled to where you were. If a dish is under the wrong category, change it on its edit page. In a room, each member's hearts are their own. (Requires the `20261228140000_find_recipes.sql` migration to be applied.)
- [ ] **Let a card decide.** On the recipe list, tap "Surprise me" → three cards lie face down. Tap one → it turns over, and its dish stands below with "View recipe". "Draw again" deals three others: what you've turned over doesn't come back while there are enough that you haven't. Open a recipe from there and go back → the cards are as you left them. Tap "Soups" → only soups are dealt.
- [ ] **Share a recipe.** On a recipe, choose Share in the ⋯ menu and open the copied link signed in as someone else → it shows the recipe, and "Add to my recipes" fills in the form with it.
- [ ] **Scale servings.** Open any recipe and change the serving count → all ingredient quantities update proportionally.
- [ ] **Shopping list merging and aisle grouping.** Add two recipes that share a common ingredient (e.g. both call for garlic) to the shopping list. The list shows a single garlic line with the combined quantity, and all ingredients are grouped by supermarket aisle.
- [ ] **Check and clear.** Check off items on the shopping list → the progress bar advances, and a moment after the last of them they move to the foot of the list, so that what's left to buy is together. Click "Done" → checked items are removed, and the food among them is listed under Ingredients.
- [ ] **Go to another room's list.** On your shopping list, choose a room in the menu at the top → it's the room's shopping list that opens, not its recipes. The same goes for the plan and the ingredients.
- [ ] **Cook with what's at home.** Open "Ingredients" and tap one of the foods it offers, or type a few ("chicken 500 g, 6 eggs, milk") → the recipes that use them are listed, those with the least missing first. Tap one thing → only the recipes with it are left. Salt, oil, sugar, flour and spices are never missing, and "onion, diced" in a recipe is the onion you have. Tap "Add what's missing to the list" → it's on the shopping list. Open the recipe → what you have is marked "At home".
- [ ] **What's at home (two browsers).** As two members of the same room, both open its Ingredients page. Add something in one → it shows in the other within ~1 second. Add a recipe that needs it to the room's shopping list → the item is marked "At home"; tap the mark to take it off the list, or off the ingredients once it's used up. (Requires the `20261228130000_room_pantry.sql` migration to be applied.)
- [ ] **Plan a week.** Open "Plan", tap the ＋ of Monday's dinner and add a recipe to it (set the servings), add another to Tuesday Lunch, then click "Add this week to shopping list" → the shopping list shows the combined, aisle-grouped ingredients, scaled to the servings you set. From a recipe itself, "Plan" puts it on a day and a meal. (Requires the `20260630190000_meal_plan.sql` migration to be applied.)
- [ ] **Fill a week at random.** On the plan, press "Random fill" and "Fill" → every meal has a dish, none of them a dessert, a drink or a sauce, and none from the three weeks before while there are others to pick. "Undo" in the message takes them off again. Open it again, choose "Favourites" → only those are picked, and it's still chosen the next time. Tick "Use up what's at home first" → the dishes that use something under Ingredients come first, and the message says how many do.
- [ ] **Tick off an eaten meal.** On the plan, tap a meal and then "Eaten" (on a computer there's a ✓ on the meal itself) → it stays in its slot, faded, and is still faded after a reload; "Add this week to shopping list" leaves it out. If it uses something under Ingredients, a message asks a moment later what's used up: tap it → it's off the ingredients; tap it again → it's back. Press "Eaten" again → the meal is back to normal. (Requires the `20261006120000_meal_plan_eaten.sql` migration to be applied.)
- [ ] **Take a dish off the plan.** Tap a dish on the plan, then "Remove from plan" at the top of what opens → the dish is gone at once, and "Undo" in the message puts it back as it was: in its old place, with its servings and note, and ticked if it was. On a room's plan the others see it go and come back; those with notifications on are only told once the "Undo" has gone.
- [ ] **Cook today's dinner.** Plan a recipe with steps for today's dinner → it's at the top of your recipes, under "Today's meals". Tap "Cook" (or tap the meal on the plan, then "Start cooking") and go through the steps to "Done" → you're back where you started, and the meal is ticked on the plan; "Undo" in the message takes the tick off again. Leave half way and come back within the evening → it goes on from the same step.
- [ ] **Get about on a phone.** The main pages are in a bar at the foot of the screen, clear of the phone's own strip there: tap each → it opens, and its icon and name turn bold; scroll down and tap it again → back to the top. None of them has a back arrow at the top, as a recipe does. In a room the bar leads to the room's own pages, and its members. Tap into a box to type in → the bar makes way for the keyboard, and is back at the very bottom after. The menu at the top has your rooms, light or dark, the language and signing out, and closes on a tap anywhere else. There's no bar while you write a recipe or cook. On a computer the pages are at the top instead.
- [ ] **Pick a recipe on a phone.** On the plan, press the ＋ of a meal → a sheet rises from the bottom with each recipe's photo (or a picture of the kind of dish it is, when it has none); the list scrolls, the page behind it doesn't, and the search box stays above the keyboard. Type an ingredient → the recipes that use it are found too. On a computer it's the usual dialog in the middle.
- [ ] **See the week at a glance.** On a phone, open the plan on the current week → all seven days and their three meals are on one screen, or nearly, and today's row, labelled "Today", is in sight and stands out: its date in a circle, its meals in black, or white in the dark. Open next week → no row is marked. Hold a finger on a meal, then drag it to another day → it's moved there, and the page scrolls along at its edges.
- [ ] **Invite someone to a room.** In a room, open Members and click "Send an invite link" → the share sheet opens, or the link is copied. Open the link in a browser that isn't signed in → the login page says it's for joining a room; sign up or log in → it asks whether to join, and goes into the room. Then enter someone's email address there → they see who invites them on every page, and a red dot on the menu, till they accept or decline. (Requires the `20261228120000_invite_links.sql` migration to be applied.)
- [ ] **Live room sync (two browsers).** Sign in as two different members of the same room in two separate browsers (or a normal + incognito window), both open the same room. In browser A: check a shopping-list item, add a recipe, tick a meal on the room's plan, rename the room, or accept an invite → browser B reflects the change within ~1 second **without reloading**. (Requires the `20261227150000_tell_open_pages.sql` migration to be applied.)
- [ ] **Live plan sync (two tabs).** Open your own plan in two tabs (or on your phone and your computer). Tick a meal in one → the other fades it within ~1 second **without reloading**; untick it → it's back to normal. (Same migration as room sync.)
- [ ] **Sign out.** Click sign out → you are redirected to `/login`. Opening another page (e.g. `/plan`) while signed out also leads to `/login`, and back to that page once signed in.

---

## Project structure (quick reference)

```
src/
  app/           Next.js App Router pages and Route Handlers
  components/    Shared UI components
  lib/           Business logic (aisle grouping, unit conversion, serving scaler)
  proxy.ts       Next.js 16 request interceptor (session refresh + auth redirects)
supabase/
  migrations/    Versioned SQL migration files applied with `npx supabase db push`
  tests/         pgTAP RLS test files
```
