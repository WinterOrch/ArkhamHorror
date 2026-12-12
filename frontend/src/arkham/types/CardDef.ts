import * as JsonDecoder from 'ts.data.json';
import { v2Optional, withDefault } from '@/arkham/parser';
import { Name, nameDecoder } from '@/arkham/types/Name';

type CardCost
  = { contents: number, tag: "StaticCost" }
  | { tag: "DynamicCost" }
  | { tag: "DeferredCost" }
  | { tag: "DiscardAmountCost" }
  | { tag: "AnyMatchingCardCost" }
  | { tag: "MatchingEnemyFieldCost" }

type SkillIcon
  = { contents: string, tag: "SkillIcon" }
  | { tag: "WildIcon" }
  | { tag: "WildMinusIcon" }

export type CustomizationDef = [string, number]

export type CardOptionType
  = { tag: "toggle", default: boolean }
  | { tag: "choice", values: string[], default: string }

export type CardOption = {
  key: string;
  type: CardOptionType;
  /* Which of the card's abilities this option scopes to; absent means the
   * option applies to the card as a whole. */
  ability?: number;
}

export type OptionValue = boolean | string

/* Per-card deckbuilding constraints, mirroring DeckRestriction in
 * backend/arkham-api/library/Arkham/Card/CardDef.hs (aeson defaultOptions:
 * tagged objects; single-field constructors carry the value in `contents`,
 * two-field constructors an array, nullary constructors only the tag).
 * Signature's contents is an InvestigatorId, which serializes as a CardCode
 * with the leading 'c' (e.g. "c01001"); traits and class symbols serialize as
 * their constructor names (e.g. "Ally", "Guardian"). */
export type DeckRestriction
  = { tag: "Signature", contents: string }
  | { tag: "CampaignModeOnly" }
  | { tag: "PerDeckLimit", contents: number }
  | { tag: "PerDeckLimitByTitle", contents: number }
  | { tag: "TraitPerDeckLimit", contents: [string, number] }
  | { tag: "MultiplayerOnly" }
  | { tag: "PurchaseAtDeckCreation" }
  | { tag: "OnlyClass", contents: string }
  | { tag: "OnlyInvestigatorWithTraits", contents: string[] }

/* In-play/game limits, mirroring CardLimit in the same Haskell module (same
 * tagged wire shape as DeckRestriction). */
export type CardLimit
  = { tag: "LimitPerInvestigator", contents: number }
  | { tag: "LimitInPlay", contents: number }
  | { tag: "LimitPerTrait", contents: [string, number] }
  | { tag: "LimitPerLocation", contents: number }
  | { tag: "MaxPerGame", contents: number }
  | { tag: "MaxPerGamePerInvestigator", contents: number }
  | { tag: "MaxPerRound", contents: number }
  | { tag: "LimitPerRound", contents: number }
  | { tag: "MaxPerTurn", contents: number }
  | { tag: "MaxPerAttack", contents: number }
  | { tag: "MaxPerTraitPerRound", contents: [string, number] }
  | { tag: "LimitPerTraitPerLocation", contents: [string, number] }

export type CardDef = {
  cardCode: string;
  doubleSided: boolean;
  classSymbols: string[];
  cardType: string;
  cardSubType?: string | null;
  art: string;
  artVariants?: Record<string, string>;
  backArtVariants?: Record<string, string>;
  level: number | null;
  stage?: number | null;
  name: Name;
  cardTraits: string[];
  /* The card's printed uses, when it has any. Only the type is decoded: the
   * amount is a GameCalculation and nothing here needs it. */
  uses?: { type: string };
  skills: SkillIcon[];
  cost: CardCost | null;
  otherSide: string | null;
  meta: Record<string, any>;
  errata: string | null;
  encounterSet?: any;
  customizations?: CustomizationDef[];
  options?: CardOption[];
  /* Behavioural markers from the card def's `cdTags`, e.g. "no-gameplay-effect". */
  tags?: string[];
  /* Deckbuilding constraints (cdDeckRestrictions); the server omits the field
   * when empty and the decoder defaults it to []. Optional like tags/options
   * so hand-built placeholder CardDefs stay valid. */
  deckRestrictions?: DeckRestriction[];
  /* Printed asset slots as SlotType constructor names, e.g. "HandSlot",
   * "ArcaneSlot" (cdSlots); omitted when empty, decoder defaults to []. */
  slots?: string[];
  exceptional?: boolean;
  permanent?: boolean;
  /* In-play/game limits (cdLimits); omitted when empty, decoder defaults to []. */
  limits?: CardLimit[];
  /* Bonded cards the engine auto-generates from this source card (cdBondedWith):
   * [count, cardCode] pairs, codes with the leading 'c'. Omitted when empty,
   * decoder defaults to []. The builder shows these as display-only info rows
   * (D6) -- they are never manually added or counted. */
  bondedWith?: [number, string][];
}

const cardCostDecoder = JsonDecoder.oneOf<CardCost>([
  JsonDecoder.object({ contents: JsonDecoder.number(), tag: JsonDecoder.literal("StaticCost") }, 'StaticCost'),
  JsonDecoder.object({ tag: JsonDecoder.literal("DynamicCost") }, 'DynamicCost'),
  JsonDecoder.object({ tag: JsonDecoder.literal("DeferredCost") }, 'DeferredCost'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxDynamicCost") }, 'MaxDynamicCost').map(() => ({ tag: "DynamicCost"})),
  JsonDecoder.object({ tag: JsonDecoder.literal("DiscardAmountCost") }, 'DiscardAmountCost'),
  JsonDecoder.object({ tag: JsonDecoder.literal("AnyMatchingCardCost") }, 'AnyMatchingCardCost'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MatchingEnemyFieldCost") }, 'MatchingEnemyFieldCost')
], 'CardCost')

const cardOptionTypeDecoder = JsonDecoder.oneOf<CardOptionType>([
  JsonDecoder.object({ tag: JsonDecoder.literal("toggle"), default: JsonDecoder.boolean() }, 'OptionToggle'),
  JsonDecoder.object({
    tag: JsonDecoder.literal("choice"),
    values: JsonDecoder.array<string>(JsonDecoder.string(), 'string[]'),
    default: JsonDecoder.string(),
  }, 'OptionChoice'),
], 'CardOptionType')

export const cardOptionDecoder = JsonDecoder.object<CardOption>({
  key: JsonDecoder.string(),
  type: cardOptionTypeDecoder,
  ability: v2Optional(JsonDecoder.number()),
}, 'CardOption')

const skillIconDecoder = JsonDecoder.oneOf<SkillIcon>([
  JsonDecoder.object({ contents: JsonDecoder.string(), tag: JsonDecoder.literal("SkillIcon") }, 'SkillIcon'),
  JsonDecoder.object({ tag: JsonDecoder.literal("WildIcon") }, 'WildIcon'),
  JsonDecoder.object({ tag: JsonDecoder.literal("WildMinusIcon") }, 'WildMinusIcon')
], 'SkillIcon')

const deckRestrictionDecoder = JsonDecoder.oneOf<DeckRestriction>([
  JsonDecoder.object({ tag: JsonDecoder.literal("Signature"), contents: JsonDecoder.string() }, 'Signature'),
  JsonDecoder.object({ tag: JsonDecoder.literal("CampaignModeOnly") }, 'CampaignModeOnly'),
  JsonDecoder.object({ tag: JsonDecoder.literal("PerDeckLimit"), contents: JsonDecoder.number() }, 'PerDeckLimit'),
  JsonDecoder.object({ tag: JsonDecoder.literal("PerDeckLimitByTitle"), contents: JsonDecoder.number() }, 'PerDeckLimitByTitle'),
  JsonDecoder.object({ tag: JsonDecoder.literal("TraitPerDeckLimit"), contents: JsonDecoder.tuple([JsonDecoder.string(), JsonDecoder.number()], '[Trait, number]') }, 'TraitPerDeckLimit'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MultiplayerOnly") }, 'MultiplayerOnly'),
  JsonDecoder.object({ tag: JsonDecoder.literal("PurchaseAtDeckCreation") }, 'PurchaseAtDeckCreation'),
  JsonDecoder.object({ tag: JsonDecoder.literal("OnlyClass"), contents: JsonDecoder.string() }, 'OnlyClass'),
  JsonDecoder.object({ tag: JsonDecoder.literal("OnlyInvestigatorWithTraits"), contents: JsonDecoder.array<string>(JsonDecoder.string(), 'string[]') }, 'OnlyInvestigatorWithTraits'),
], 'DeckRestriction')

const cardLimitDecoder = JsonDecoder.oneOf<CardLimit>([
  JsonDecoder.object({ tag: JsonDecoder.literal("LimitPerInvestigator"), contents: JsonDecoder.number() }, 'LimitPerInvestigator'),
  JsonDecoder.object({ tag: JsonDecoder.literal("LimitInPlay"), contents: JsonDecoder.number() }, 'LimitInPlay'),
  JsonDecoder.object({ tag: JsonDecoder.literal("LimitPerTrait"), contents: JsonDecoder.tuple([JsonDecoder.string(), JsonDecoder.number()], '[Trait, number]') }, 'LimitPerTrait'),
  JsonDecoder.object({ tag: JsonDecoder.literal("LimitPerLocation"), contents: JsonDecoder.number() }, 'LimitPerLocation'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxPerGame"), contents: JsonDecoder.number() }, 'MaxPerGame'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxPerGamePerInvestigator"), contents: JsonDecoder.number() }, 'MaxPerGamePerInvestigator'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxPerRound"), contents: JsonDecoder.number() }, 'MaxPerRound'),
  JsonDecoder.object({ tag: JsonDecoder.literal("LimitPerRound"), contents: JsonDecoder.number() }, 'LimitPerRound'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxPerTurn"), contents: JsonDecoder.number() }, 'MaxPerTurn'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxPerAttack"), contents: JsonDecoder.number() }, 'MaxPerAttack'),
  JsonDecoder.object({ tag: JsonDecoder.literal("MaxPerTraitPerRound"), contents: JsonDecoder.tuple([JsonDecoder.string(), JsonDecoder.number()], '[Trait, number]') }, 'MaxPerTraitPerRound'),
  JsonDecoder.object({ tag: JsonDecoder.literal("LimitPerTraitPerLocation"), contents: JsonDecoder.tuple([JsonDecoder.string(), JsonDecoder.number()], '[Trait, number]') }, 'LimitPerTraitPerLocation'),
], 'CardLimit')

export const cardDefDecoder = JsonDecoder.object<CardDef>(
  {
    art: JsonDecoder.string(),
    artVariants: withDefault({}, JsonDecoder.record(JsonDecoder.string(), 'ArtVariants')),
    backArtVariants: withDefault({}, JsonDecoder.record(JsonDecoder.string(), 'BackArtVariants')),
    level: withDefault(null, JsonDecoder.number()),
    stage: JsonDecoder.oneOf([
      JsonDecoder.number(),
      JsonDecoder.null().map(() => undefined),
      JsonDecoder.undefined(),
    ], 'optional stage'),
    otherSide: withDefault(null, JsonDecoder.string()),
    cardType: JsonDecoder.string(),
    cardSubType: withDefault(null, JsonDecoder.string()),
    cardCode: JsonDecoder.string(),
    doubleSided: withDefault(false, JsonDecoder.boolean()),
    classSymbols: withDefault([], JsonDecoder.array<string>(JsonDecoder.string(), 'string[]')),
    cardTraits: withDefault([], JsonDecoder.array<string>(JsonDecoder.string(), 'string[]')),
    skills: withDefault([], JsonDecoder.array<SkillIcon>(skillIconDecoder, 'SkillIcon[]')),
    name: nameDecoder,
    cost: withDefault(null, cardCostDecoder),
    meta: withDefault<Record<string, any>>({}, JsonDecoder.record(JsonDecoder.succeed(), 'CardDef.meta')),
    errata: withDefault(null, JsonDecoder.string()),
    encounterSet: v2Optional(JsonDecoder.succeed()),
    uses: v2Optional(JsonDecoder.object({ type: JsonDecoder.string() }, 'Uses')),
    customizations: withDefault<CustomizationDef[]>([], JsonDecoder.array(JsonDecoder.tuple([JsonDecoder.string(), JsonDecoder.number()], 'CustomizationDef'), 'CustomizationDef[]')),
    options: withDefault<CardOption[]>([], JsonDecoder.array<CardOption>(cardOptionDecoder, 'CardOption[]')),
    tags: withDefault<string[]>([], JsonDecoder.array<string>(JsonDecoder.string(), 'string[]')),
    deckRestrictions: withDefault<DeckRestriction[]>([], JsonDecoder.array<DeckRestriction>(deckRestrictionDecoder, 'DeckRestriction[]')),
    slots: withDefault<string[]>([], JsonDecoder.array<string>(JsonDecoder.string(), 'string[]')),
    exceptional: withDefault(false, JsonDecoder.boolean()),
    permanent: withDefault(false, JsonDecoder.boolean()),
    limits: withDefault<CardLimit[]>([], JsonDecoder.array<CardLimit>(cardLimitDecoder, 'CardLimit[]')),
    bondedWith: withDefault<[number, string][]>([], JsonDecoder.array<[number, string]>(JsonDecoder.tuple([JsonDecoder.number(), JsonDecoder.string()], '[number, CardCode]'), '[number, CardCode][]')),
  },
  'CardDef',
);
