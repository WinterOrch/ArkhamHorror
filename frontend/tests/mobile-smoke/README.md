# Mobile smoke suite (P4)

Playwright computed-style / layout smoke tests for the mobile upgrade
(`docs/mobile-ux-upgrade-plan.md` §4 P4, §5 matrix). They assert the CSS
contract P0–P3 established, at the plan's device viewports:

| Project | Viewport | Branch |
|---|---|---|
| phone-360x640 | 360×640 | mobile (≤800) |
| phone-390x844 | 390×844 | mobile |
| phone-414x896 | 414×896 | mobile |
| landscape-667x375 | 667×375 | mobile (body must stay 16px — the P0 landscape fix) |
| landscape-844x390 | 844×390 | **desktop** (>800, zero-regression gate) |
| desktop-1440x900 | 1440×900 | **desktop** (zero-regression gate) |

## Running

```sh
cd frontend
npm i                          # installs @playwright/test
npx playwright install --with-deps chromium   # browser + system libraries
npm run dev                    # vite dev, port 8080 (or set MOBILE_SMOKE_BASE_URL)
npm run test:mobile-smoke
```

Environment variables:

- `MOBILE_SMOKE_BASE_URL` — target origin, default `http://127.0.0.1:8080`.
- `MOBILE_SMOKE_GAME_URL` — full URL of an active game (hash route included).
  **The game-board spec skips without it**: it needs a real backend, a logged
  in session and a running game. Everything else runs backend-free.
- `MOBILE_SMOKE_STORAGE_STATE` — optional Playwright storageState JSON with
  the session for that backend (see `playwright.config.mjs`).

## What runs without a backend

`sign-in-smoke.spec.mjs` targets `/#/sign-in`, the one route that renders
fully signed-out. Its only server dependency is the `/health` probe
(`SignIn.vue`), which the spec stubs with `page.route` so the form — not the
SERVICE UNAVAILABLE panel — is measured. Asserted:

- `getComputedStyle(document.body).fontSize === "16px"` at every viewport;
- no page-level horizontal scroll (`scrollWidth <= clientWidth`);
- `--card-width` resolves to 72px on ≤800px projects, and to the desktop
  `min(2.5vw + 20px, 60px)` value (41.1px @844, 56px @1440) on >800px ones;
- `--card-token-width` 26px mobile / 25px desktop;
- base button font-size 14px mobile / 12px desktop, and the mobile-only
  `::after` hit-area overlay (≥44px effective target).

## What needs a backend (and a real device for the rest)

`game-board.spec.mjs` asserts the in-game subset: body 16px, no page-level
horizontal scroll, the bottom `nav.mobile-player-tabs` bar visible with its
four buttons on **portrait ≤800px** projects, rendered-but-hidden on ≤800px
landscape (the bar's media branch is portrait-only, PlayerTabs.vue), and
absent on >800px; plus `.game-main` fitting the viewport height (the P2 dvh
layout). Gesture paths (pinch,
inertia, long-press, swipe-close), safe-area behaviour and the address-bar
collapse are **real-device items** — see the delivery doc's verification
checklist (`docs/mobile-ux-delivery.md`).

## CI

`.github/workflows/mobile-checks.yml` runs the font-size scan (budget-gated)
and the unit tests on every push/PR. The smoke suite is wired as a
manual-dispatch job there because CI has no backend; run it locally against
`vite dev` (sign-in specs) or a deployed server (game specs). When dispatching
with `game_url`, the session must come from the `MOBILE_SMOKE_STORAGE_STATE`
repository secret (a Playwright storageState JSON) — the workflow writes it to
a temp file and exports the env var the config reads; without it the game
specs only work against an auth-free target.