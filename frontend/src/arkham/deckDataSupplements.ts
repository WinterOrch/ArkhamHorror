/* Upstream deck-data gaps: the ONE spelling of what ArkhamDB does not carry.
 *
 * r8 §4.2 audited the full export: nine investigator records lack
 * deck_options (three of them also deck_requirements) and are reachable from
 * the picker or by URL/import. r8 §5.2 C2 forbids inventing deck_options in
 * the slim layer, so the table DECLARES the gaps instead: each entry pins its
 * evidence (the printed text, or the audited absence of it) and says whether
 * the record is independently buildable.
 *
 * The table itself lives in data/deckDataGaps.json so the factory gate
 * (scripts/slim-cards.cjs, prebuild) and this module read the SAME keys -- a
 * new upstream gap fails the build instead of silently degrading a panel.
 * Consumers:
 *   - the investigator panel (honest "no build options" state, deck size "—")
 *   - cardImages.portraitImage (bonded faces borrow their owner's portrait)
 *   - WP11 picker exclusion (isBuildableInvestigator)
 */
import gaps from '@/arkham/data/deckDataGaps.json'

export type DeckDataGap = {
  /* Why the record has no deckbuilding data upstream. */
  kind: 'bonded-face' | 'unbuildable' | 'options-missing'
  /* Evidence pin: printed text or the audited absence of it. */
  source: string
  /* Whether a deck can be built around this record at all. */
  buildable: boolean
  /* Bonded faces have no portrait of their own on the CDN; borrow the owner's. */
  portraitAlias?: string
}

export const UPSTREAM_DECK_DATA_GAPS = gaps as Record<string, DeckDataGap>

const bare = (code: string) => code.replace(/^c/, '')

export function deckDataGap(code: string): DeckDataGap | null {
  return UPSTREAM_DECK_DATA_GAPS[bare(code)] ?? null
}

export function hasDeckDataGap(code: string): boolean {
  return deckDataGap(code) !== null
}

/* A record the builder cannot build around (bonded face / printed unbuildable
 * / upstream options gap). WP11 consumes this for picker exclusion. */
export function isBuildableInvestigator(code: string): boolean {
  const gap = deckDataGap(code)
  return gap ? gap.buildable : true
}

/* The portrait a record should display when its own code has no CDN asset. */
export function portraitAlias(code: string): string | null {
  return deckDataGap(code)?.portraitAlias ?? null
}
