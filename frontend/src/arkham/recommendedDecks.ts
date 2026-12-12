/* Recommended decks (decision D3): a static curated catalog of community
 * top-liked ArkhamDB decklists, seeded per investigator by
 * scripts/seed-recommended-decks.cjs from harness/fixtures/decks/. Refresh
 * cadence and per-investigator scraping are documented in that script.
 *
 * Loading is two steps: the catalog answers instantly (offline, no network),
 * then the chosen entry's card list is fetched through the existing
 * POST arkham/decks/fetch endpoint (api.fetchDeckList). The builder loads the
 * result as a draft; saving a manually edited draft clears its url (D1), so a
 * seeded deck detaches from its source on first save. The UI must show the
 * sourceUrl as attribution (community convention, D3). */
import recommendedDecksJson from '@/arkham/data/recommended-decks.json'
import { fetchDeckList } from '@/arkham/api'
import type { ArkhamDbDecklist } from '@/arkham/types/Deck'

export interface RecommendedDeckEntry {
  name: string
  /* WP4-S5: optional zh display alias; zh locales prefer it, attribution and
   * the fetch payload keep using the canonical arkhamdb source. */
  nameZh?: string
  sourceUrl: string
  seededAt: string
}

const catalog: Record<string, RecommendedDeckEntry[]> = recommendedDecksJson

/* Entries for one investigator; empty for investigators the seed does not
 * cover yet (the tab shows an empty state, D3). */
export function recommendedDecksFor(investigatorCode: string): RecommendedDeckEntry[] {
  return catalog[investigatorCode] ?? []
}

/* Fetch the entry's card list from ArkhamDB via the server. */
export function loadRecommendedDeck(entry: RecommendedDeckEntry): Promise<ArkhamDbDecklist> {
  return fetchDeckList(entry.sourceUrl)
}
