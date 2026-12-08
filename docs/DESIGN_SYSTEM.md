# Daevora · Design system and reusable parts

What was built in the redesign, and how to reuse it when you add a page or component.
For the AI and generation flow, see [AI_PIPELINE.md](AI_PIPELINE.md).

---

## 1. Rules of the look

| Rule | How it is enforced |
|---|---|
| Black and white, glossy glass | Colors come from `--ds-*` tokens only (no hex values in components) |
| Color only for status | Green `--ds-ok` (active, credits added), orange `--ds-warn` (pending, warnings), red `--ds-danger` (suspended, credits removed, errors) |
| Every corner 6px | `--ds-radius: 6px`, plus a global `* { border-radius: var(--ds-radius) !important }` in `studio.css` |
| Light and dark theme | `<html data-theme="light|dark">`, chosen in **Settings** |
| Smooth motion | Shared easing and durations (`--ds-ease`, `--ds-spring`, `--ds-dur*`); everything respects "Reduce motion" |
| Sign-in page is always white | `useForcedTheme('light')` (see section 4) |

If you need a color that is not a token, add a token in `tokens.css` (light and dark values) rather than a hex in a component.

---

## 2. Where things live

```
src/
  styles/foundation/tokens.css   all --ds-* tokens, light + dark
  styles/foundation/tailwind.css shadcn variables, mapped onto the tokens
  styles/theme/mono.css          bridges old variables (--ink, --fr-*, --app-*) to tokens; app shell glass
  styles/theme/studio.css        app styles (legacy, now token-based)
  components/kit/                the UI kit (section 3)
  components/brand/              logo + AI avatar (section 5)
  theme/ThemeContext.jsx         theme provider and hooks (section 4)
  hooks/                         shared hooks (section 6)
  features/admin/                admin panel (page, components, api, constants, admin.css)
  features/settings/             settings page
  auth/components/               login / signup (LoginPage, LoginHero, login.css)
public/theme-init.js             sets the theme before first paint (no flash)
```

CSS load order (in `main.jsx`): tokens → tailwind → legacy styles → ui → studio → `kit.css` → `mono.css`.

---

## 3. UI kit (`@/components/kit`)

Import from the barrel: `import { Button, TextField, Modal } from '@/components/kit';`
Styles are in `kit.css` (loaded once in `main.jsx`); every class starts with `ui-`.

| Component | Use it for | Key props |
|---|---|---|
| `Button` | Any action | `variant`: `solid` · `ghost` · `ok` (green) · `danger` (red); `size="sm"`; `icon` (square); `block` (full width) |
| `IconButton` | Bordered icon button with tooltip and badge (chat History, New chat) | `label` (required, a11y), `tip`, `badge` (number) |
| `TextField` | Every text input: label, icon, trailing action, hint | `label`, `icon`, `trailing`, `hint`, `invalid`, plus any `<input>` prop |
| `Field` | Small plain labelled input | `label`, plus `<input>` props |
| `Segmented` | Tabs or a choice with a sliding thumb | `value`, `options=[{value,label,icon?,count?}]`, `onChange`, `role="tablist"` or `"radiogroup"`, `block` |
| `Collapse` | Fluid expand / collapse (closed content is `inert`) | `open`, `id` |
| `Section` | Collapsible glass card with a header | `icon`, `title`, `description`, `defaultOpen` |
| `Modal` | Dialog: animated, Escape to close, focus restore, bottom sheet on phones | `open`, `onClose`, `title`, `description`, `icon`, `busy`, `width` |
| `Switch` | On / off toggle | `checked`, `onChange`, `label` |
| `Pill` | Status badge | `variant`: `solid` · `muted` · `ok` · `warn` · `danger`; `dot`, `pulse` |
| `Meter` | Progress bar | `value` (0–100), `label` |
| `Alert` | Inline message | `tone`: `danger` · `warn` · `ok`; `icon`, `action` |
| `Empty` | Empty state | `icon`, `title`, `action` |
| `RelativeTime` | "3 min ago", all instances share one 30s timer | `value`, `prefix` |
| `cx`, `motionReduced` | Class joiner; "should I skip animation?" check | n/a |

Examples:

```jsx
<TextField label="Email" icon={<Mail />} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />

<Segmented value={tab} onChange={setTab} label="View" options={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'Pending', count: 3 }]} />

<Button variant="solid" block type="submit">Save</Button>
<IconButton label="History" badge={2} onClick={open}><History /></IconButton>
```

Building a new component: style it with tokens (`var(--ds-ink)`, `var(--ds-line)`, `var(--ds-glass-2)` …), use `var(--ds-dur) var(--ds-ease)` for transitions, and add a `@media (prefers-reduced-motion: reduce)` rule for anything that loops.

---

## 4. Theme (`@/theme/ThemeContext.jsx`)

```jsx
const { theme, preference, setPreference, reduceMotion, setReduceMotion } = useTheme();
setPreference('dark'); // 'light' | 'dark' | 'system'
```

- Saved in `localStorage` (`fr.theme`, `fr.reduceMotion`) and applied before paint by `public/theme-init.js`. It is an external file because the CSP blocks inline scripts.
- **`useForcedTheme('light')`** pins a theme while a component is mounted, without changing the user's saved choice. The login page uses it.
- `AuthGate` stores `fr.signedIn = "1"` (no personal data) so `theme-init.js` can paint the sign-in page white straight away.
- To style for dark only: `:root[data-theme='dark'] .my-thing { … }`. Usually not needed, because the tokens already switch.

---

## 5. Brand (`@/components/brand`)

| Piece | Use |
|---|---|
| `BRAND` | `{ name: 'Daevora', tagline, description }`: never hard-code the name |
| `BrandMark` | The logo (dress + AI sparkle), `currentColor`, size via `className` |
| `MARK_PATHS` | The logo's SVG paths, shared by the favicon and the touch icon |
| `AiAvatar` | The assistant's animated face |

```jsx
<span className="brand-mark"><BrandMark /></span>
<h1>{BRAND.name}</h1>
```

**AiAvatar moods**: `idle` (breathes, blinks) · `listening` (user typing) · `thinking` (writing a reply) · `creating` (generating an image) · `happy` (just finished) · `error` (failed).
`still` turns motion off (used for the avatars repeated down the chat log). The tile size and background come from `className` (e.g. `.avatar`).

```jsx
const mood = useAiMood({ typing, working, creating, failed });
<AiAvatar className="avatar" mood={mood} />
```

Assets: `public/favicon.svg`, `public/apple-touch-icon.png` (180px), `public/Images/login-model.jpg` (login hero).

---

## 6. Shared hooks (`@/hooks`)

| Hook | Does |
|---|---|
| `useAiMood({ typing, working, creating, failed, holdMs })` | Activity → avatar mood; shows `happy` / `error` for `holdMs` after a run ends |
| `useCountUp(value, duration)` | Animated number (stat tiles); instant when motion is reduced |
| `useStoredState(key, initial)` | `useState` persisted in `localStorage` |
| `useMediaQuery(query)` | Live media-query match |
| `useCredits(onError)` | The signed-in user's credit balance |

Formatting (`@/lib/format.js`): `formatNumber`, `formatCompact` (1.2k), `formatRelative` ("5 min ago"), `formatDay`.

---

## 7. Responsive and performance

- Breakpoints used: 1024px (tablet), 900px (sidebar becomes a drawer), 640px (phone), 380px (small phone), `max-height: 520px` + landscape (phone on its side).
- Touch (`pointer: coarse`): 44px tap targets and 16px input text (stops iOS zoom). `hover: none`: no sticky hover lifts.
- Phones: modals become bottom sheets; safe-area insets for notches (`viewport-fit=cover`).
- Lighter blur on small screens; solid surfaces with `prefers-reduced-transparency`.
- Long lists use `content-visibility: auto`; heavy rows are `memo` with stable callbacks; search uses `useDeferredValue`.
- Pages are lazy-loaded (`React.lazy`) in `App.jsx`.

---

## 8. Admin API security (`backend/handlers/admin.js`)

- Every request needs a valid session **and** the `admin` role (401 / 403 otherwise).
- POSTs must be `Content-Type: application/json` with an `Origin` matching the host (CSRF guard).
- Input checks: UUID format, credit change limit (100,000), description length (200), admins cannot be edited through client actions, credits cannot exceed the pool.
- Errors are logged server-side and returned as generic messages; responses send `nosniff` and `no-store`.
- `GET ?action=summary` is the cheap pending-count call behind the sidebar badge (polled every 2 minutes).
- Login and signup (`api/_auth.js`) validate the identifier and escape `%` / `_` before database `ilike` lookups.
- Tests: `src/__tests__/api/admin-handler.test.js`.

**Vercel function limit:** the Hobby plan allows 12 functions per deployment, and each `.js` file in `api/` that does not start with `_` is one function (10 today).
`/api/login`, `/api/signup`, `/api/session` and `/api/logout` share one function, `api/auth.js`, through a rewrite in `vercel.json`.
Before adding a new endpoint, put it behind an existing function the same way, or keep helpers in `_`-prefixed files.

---

## 9. Checks

```bash
npm run build      # Vite 8
npx vitest run     # unit + component tests
npm audit          # 0 vulnerabilities at the time of writing
```

`theme-tokens.test.js` fails if any stylesheet in `src` redefines a shadcn variable (`--accent`, `--ring` …). Only `tailwind.css` may.

---

## 10. Checklist for a new page

1. Create `src/features/<name>/` with the page, its components and one CSS file.
2. Build it from kit components; style it with `--ds-*` tokens only.
3. Lazy-load it in `App.jsx`, add it to `PAGE_TITLES` and a nav group.
4. Check it at 375px, 768px, landscape phone, and in both themes, with "Reduce motion" on and off.
5. Run the build and tests.

## Credits lock (0 balance)

- `isOutOfCredits(credits)` / `cannotAfford(credits, cost)` in `src/lib/credits.js`. Unknown (loading) and unlimited balances never lock.
- `<OutOfCredits onRequest pendingRequest compact />` in `src/components/common/`: the notice shown in the chat composer and at the top of studio pages. Pages stay visible; Send, Photos, Improve, Generate and the prompt helper are disabled.
- Server: `requireActiveUser(req, res, bucket, { needCredits: true })` in `backend/guard.js` answers 402 `OutOfCredits` for chat, prompt helper, photo analysis and image jobs. The quality score is exempt (it runs after the generation that may use the last credit). Admins are never locked.

## Admin

- `RequestCard` (`src/features/admin/components/`): requested amount, current balance and balance after, the client's note, Approve (amount can be changed first) and Decline. The Requests tab filters Pending / History.
- `ClientCard` flags a 0 balance as locked (red) with +10 / +50 quick top-up, and links an open request to the Requests tab.

## Brand and meta

- Name: `BRAND.name` = "Daevora" (app and assistant share the name).
- `index.html`: description, keywords, Open Graph and X cards with `/og-image.jpg` (1200×630), theme colours for light and dark, web manifest, JSON-LD. `public/robots.txt` allows the site and blocks `/api/`.

## Token billing (chat uses credits)

- Every OpenAI call is billed as credits (chat turns, catalogue listings, the prompt helper, photo analysis and the quality check): `TOKENS_PER_CREDIT` tokens (env, default 20,000) = 1 credit.
- `charge_client_token_usage` (migration 004) does it atomically: tokens below a full credit carry over in `profiles.tokens_unbilled`, admins are never charged, the balance never goes below 0, and each charge is a `usage` row in the ledger ("AI usage" in the admin activity feed).
- Admin Activity tab (`ActivityFeed.jsx`): search (user, description, job id; words combine), type filter with counts, in/out totals for what is shown, grouped by day under sticky headers, in its own smooth scroll area with a back-to-top button. Clicking a username filters to that client. The admin API returns the latest 500 entries.
- `chargeClientTokenUsage()` in `backend/handlers/credits.js` sums all calls of one request and bills once, also when the request fails half-way. `bill: false` (count only) is available but no endpoint uses it. Before 004 is applied it only counts tokens, as before.
- The chat turn response carries `billing: { tokens, charged, balance }`; the chat refreshes the credit badge when `charged > 0`.

## Image jobs settle to their real cost

- An image job is charged an estimate when it starts (`computeAgentCost` / `computeTryonCost`). The job id and that charge go into `fashn_jobs` (migration 005, `registerFashnJob` in `backend/fashnJobs.js`).
- On every status poll the render proxy checks the job belongs to the caller (another user's job gets a 404). When the job is finished, it settles once: the real cost comes from the `x-fashn-credits-used` header or the body's `credits_used`. A failed or canceled job costs 0.
- `settle_fashn_job` charges the difference when the job cost more (never below a 0 balance; the rest is written off) and refunds it when the job cost less or failed. Admins are never charged.
- A completed job that reports no cost keeps the estimate, and so does a job nobody polls to the end (the tab was closed). Before 005 is applied, jobs keep the estimate as before.
- Dev (`vite.config.js` `devApi`), Express (`backend/server.js`) and Vercel (`api/render.js`) all use the same logic, so local runs charge and settle like production.
