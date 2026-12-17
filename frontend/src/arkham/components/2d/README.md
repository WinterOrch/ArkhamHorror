# 2D diorama — S0 (WP19)

Branch `campaign-2d`. S0 is a **prototype slice**: a replay-fixture loader, a pure
Director, a generic-back renderer, and the anti-leak / budget gates. **No route is
registered**, so nothing here ships: `vite build`'s only input is `index.html`, and
the production bundle is byte-identical to `4efa0a6` (verified against the served
`index-kJwFEw1j.js`, `index-qn3RO8vn.css`, `DeckBuilder-DMOplH5X.js`).

S1 wires the lazy route `/games/:gameId/2d` behind the route-meta + localStorage
opt-in gate (default OFF) and the live subscription. Do not start S1 before the
supervisor's S0 acceptance PASS.

## Files

| File | Role |
| --- | --- |
| `DirectorQueue.ts` | Pure `deriveBeats(prev, next, discreteMsgs, newLogRows, opts)`. No DOM, no timers, no randomness. Also the disclosure projections (`publicRoomView`, `publicEnemyView`, `publicInvestigatorView`, `roomDetailFace`) and the residency selector. |
| `Diorama.vue` | Stage shell: ≤2 resident rooms, one Canvas2D token overlay, fog above the canvas, sprites above the fog, DPR-capped resize, dispose zeroes the canvas. |
| `RoomLayer.vue` | Six parallax layers (far/mid/near/occluder/door-mask/light-cone). Unrevealed ⇒ one flat generic back plate. `poster` ⇒ zero decoded image bytes (see `sceneBudget.ts`). |
| `FogMask.vue` | SVG even-odd mask; opacity is `fogOpacity(room)` — a function of `revealed` only. |
| `InvestigatorSprite.vue` | Procedural paper-doll parts + a `portrait` cutout seam for S4. |
| `dioramaStyles.scss` | Token mixin. Every colour is a `color-mix` of a frozen token; **zero new hex**. |
| `dioramaMessages.ts` | `mergeMessages` install/reset for `diorama.*` (en / zh-cn). Kept out of `locales/en.ts` so the cold load does not pay for it. zh-cn reveal wording is **未翻开**, not 揭示. |
| `sceneBudget.ts` | The enforced decoded-memory policy (DEVIATION-WP19-BUDGET-2ROOM). |
| `../composables/useRenderLoop.ts` | Invalidate-driven `useRafFn`: **0 rAF while idle**, `MAX_DPR = 2`, visibility / intersection / reduced-motion guards. |
| `../views/Game2D.vue` | Placeholder shell, intentionally unrouted in S0. |

## Contract anchors honoured

- **C1** — `PublicGame` ships the whole unredacted `Game` to every subscriber
  (`Arkham/Game.hs:897`, `Api/Arkham/Helpers.hs:211-214`, `Foundation.hs:281-290`).
  Disclosure is therefore a **render discipline**, enforced by the projections and
  by `tests/diorama-leak.test.mjs`: never `revealClues`,
  `revealedConnectedMatchers`, printed shroud, or another seat's hand. An
  unrevealed room gets a **flat generic back** — a silhouette would leak identity.
- **C2** — `location.tokens.Clue`, `enemy.engagedInvestigators`,
  `enemy.placement` (`Unplaced` arrives as `{tag:'OtherPlacement',contents:'Unplaced'}`).
  Numbers come from `modified*`, never the slim card table. `hunter`/`aloof` are
  not on the wire, so they are never inferred.
- **C4** — the decoder normalises `WindowChooseOne`/`PlayerWindowChooseOne` to
  `ChooseOne` and keeps the distinction in `isWindow`/`isPlayerWindow`
  (`types/Question.ts:580-597`). `hasOpenInterrupt` reads the flags, not the tag.
- **C5 / C9 / C10 / C11** — order key is log **`seq`**, never array index;
  `scenarioSteps` decrease ⇒ `Rollback` + clear pending; a live seq gap ⇒ `Resync`
  from the snapshot; **replay disables gap inference** (snapshot authority).
- **C13①** — `ClueTransfer` / `SkillResultBadge` are held while a skill test or a
  window question is open, and released when it resolves.
- **C12 / U5** — ≤2 resident rooms; decoded memory inside the 32MB cap.

## Registered deviations

- **DEVIATION-WP19-A7-SPLIT** (pre-approved): A7 is two assertions, not one
  weakened one. **A7a** same-mode determinism (live↔live, replay↔replay, `Resync`
  included). **A7b** cross-mode presentation equivalence after excluding *only*
  transport-reliability beats (`Resync`); `Rollback` stays in, because it is
  semantic history. `presentationBeats` re-indexes `order` after filtering, since
  `order` is a positional tie-break, not semantics.
- **DEVIATION-WP19-BUDGET-2ROOM** (reported, awaiting approval): U5 (one room =
  1400×800×6 = 26.9MB decoded, ~5MB for the atlas, 32MB cap) and C12 (two rooms
  resident) are arithmetically incompatible if both rooms hold six decoded layers
  (53.8MB). Resolution **enforces** the cap instead of relaxing it: the focused
  room owns the six image-backed layers; a resident neighbour is geometry plus a
  flat CSS poster with **zero** decoded image bytes, promoted when the pan lands.
  26.9 + 0 + ≤5 = 31.9MB ≤ 32MB. S0's boards are pure CSS, so image bytes are zero
  today; `tests/diorama-leak.test.mjs` pins the accounting for S4's AVIF boards.

## Gates

- `tests/diorama-director.test.mjs` — 17 tests (ordering, undo, resync, replay
  tolerance, fast-window hold/release, privacy, enemy publication, A7a/A7b).
- `tests/diorama-leak.test.mjs` — 14 SSR tests (A1–A10 disclosure matrix, C12
  residency + budget).
- `tests/mobile-smoke/diorama-s0.spec.mjs` — 6 browser tests × {390×844,
  1440×900}: the **fog pixel gate** (a hidden token reads back as 100% fog colour
  from a real screenshot, with a revealed control so it cannot pass vacuously),
  the **idle 0-rAF** anchor, the DPR-2 cap, and the disclosure DOM.
- `tests/diorama-harness.{html,ts}` — dev/test-only mount point (S0 has no route).
- `tests/fixtures/diorama/gathering-replay.json` — raw wire JSON harvested from a
  live solo **The Gathering (01104)** game, decoded by the production
  `gameDecoder.decodePromise`. Stubs in `load.mjs` stay **raw-wire** (token
  pair-lists, `c`-prefixed codes); re-decoding an already-decoded game fails.