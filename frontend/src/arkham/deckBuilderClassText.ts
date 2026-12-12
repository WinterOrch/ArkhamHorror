/* D10 (docs/deckbuilder-design/README.md): inside the deckbuilder, class
 * display has a single source — the locale's classNames (生存者), not the
 * card data's faction_name (求生者). cardDetails.cardClassNames keeps its
 * data-first default for every other surface (card list, in-game details);
 * the builder opts in through the i18nClassNames prop on CardDetailsModal
 * and CardOverlay, which DeckBuilder.vue sets. The data-term difference is
 * registered upstream localization debt, not fixed here. */
import type { CardDef } from '@/arkham/types/CardDef'
import { currentLocale, messagesFor } from '@/locales/i18n'

/* Raw message read (the cardDetails.ts localString doctrine): read the
 * loaded messages directly rather than through t(), so this works outside
 * component context and class names with vue-i18n syntax characters stay
 * literal. classNames lives in the eager base scope, so it is present
 * before the builder's lazy deckBuilder scope merges. */
function classNamesTable(): Record<string, unknown> {
  const table = messagesFor(currentLocale()).classNames
  return table && typeof table === 'object' ? (table as Record<string, unknown>) : {}
}

const className = (code: string): string | null => {
  const name = classNamesTable()[code.toLowerCase()]
  return typeof name === 'string' && name ? name : null
}

/* The builder's class list for a card, in the card's own class order
 * (mirrors cardClassNames' contract, i18n-first). */
export function builderClassNames(card: CardDef): string[] {
  return card.classSymbols.map((sym) => className(sym) ?? sym)
}

/* The overlay's single faction line: the i18n name for the record's faction
 * code, falling back to the data term for codes the locale does not name
 * (e.g. mythos encounter cards). */
export function builderFactionName(factionCode: string, dataName: string): string {
  return className(factionCode) ?? dataName
}
