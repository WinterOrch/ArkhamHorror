/* Shared card-preview resolution for the two reading surfaces: the hover /
 * long-press magnifier (CardOverlay.vue) and the mobile tap bottom sheet
 * (MobileCardSheet.vue). Both read the same DOM dataset contract for the
 * image and the same ArkhamDB records for the text, so the logic lives here
 * once; each surface keeps its own reactive wiring around it. */
import { cardImg } from '@/arkham/helpers'
import { homebrewTokenMap } from '@/arkham/homebrewAssets'
import type { ArkhamDBCard } from '@/stores/dbCards'

/* Resolve the previewed face from a card element: explicit dataset image id,
 * an <img class="card"> src, a background-image div, a data-target redirect,
 * or a plain data-image URL. */
export function cardPreviewImage(el: HTMLElement, depth = 0): string | null {
  if (depth > 3) return null // avoid runaway recursion

  if (el.dataset.imageId) return cardImg(el.dataset.imageId)

  if (
    el instanceof HTMLImageElement &&
    el.classList.contains('card') &&
    !el.closest('.revelation')
  ) {
    return el.src || null
  }

  if (el instanceof HTMLDivElement && el.classList.contains('card')) {
    const bg = el.style.backgroundImage
    if (!bg || bg === 'none') return null
    return bg.slice(4, -1).replaceAll('"', '') // strip url("...")
  }

  if (el.dataset.target) {
    const target = document.querySelector<HTMLElement>(`[data-id="${el.dataset.target}"]`)
    return target ? cardPreviewImage(target, depth + 1) : null
  }

  return el.dataset.image ?? null
}

const TOKEN_MAP: Record<string, string> = {
  '[action]': '<span class="action-icon"></span>',
  '[fast]': '<span class="fast-icon"></span>',
  '[free]': '<span class="free-icon"></span>',
  '[reaction]': '<span class="reaction-icon"></span>',
  '[willpower]': '<span class="willpower-icon"></span>',
  '[intellect]': '<span class="intellect-icon"></span>',
  '[combat]': '<span class="combat-icon"></span>',
  '[agility]': '<span class="agility-icon"></span>',
  '[wild]': '<span class="wild-icon"></span>',
  '[guardian]': '<span class="guardian-icon"></span>',
  '[seeker]': '<span class="seeker-icon"></span>',
  '[rogue]': '<span class="rogue-icon"></span>',
  '[mystic]': '<span class="mystic-icon"></span>',
  '[survivor]': '<span class="survivor-icon"></span>',
  '[elder_sign]': '<span class="elder-sign"></span>',
  '[auto_fail]': '<span class="auto-fail"></span>',
  '[skull]': '<span class="skull-icon"></span>',
  '[cultist]': '<span class="cultist-icon"></span>',
  '[tablet]': '<span class="tablet-icon"></span>',
  '[elder_thing]': '<span class="elder-thing-icon"></span>',
  '[bless]': '<span class="bless-icon"></span>',
  '[curse]': '<span class="curse-icon"></span>',
  '[frost]': '<span class="frost-icon"></span>',
  '[blood]': '<span class="blood-icon"></span>',
  '[per_investigator]': '<span class="per-player"></span>',
  '[seal_a]': '<span class="seal-a-icon"></span>',
  '[seal_b]': '<span class="seal-b-icon"></span>',
  '[seal_c]': '<span class="seal-c-icon"></span>',
  '[seal_d]': '<span class="seal-d-icon"></span>',
  '[seal_e]': '<span class="seal-e-icon"></span>',
  '[day]': '<span class="day-icon"></span>',
  '[night]': '<span class="night-icon"></span>',
  '[codex]': '<span class="codex-icon"></span>',
  ...homebrewTokenMap,
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const tokenRE = new RegExp(Object.keys(TOKEN_MAP).map(escapeRegExp).join('|'), 'g')
const replaceText = (text: string): string =>
  !text
    ? ''
    : text
        .replaceAll('[[', '<span style="font-style: italic; font-weight: bold">')
        .replaceAll(']]', '</span>')
        .replaceAll('<i>', '<span style="font-style: italic;">')
        .replaceAll('</i>', '</span>')
        .replace(tokenRE, (m) => TOKEN_MAP[m] ?? m)

/* Issue 7: whitelist sanitizer for db prose. ArkhamDB text carries <b>/<i>
 * markup and [token] glyphs; rendering it as plain text showed the raw tags,
 * rendering it unsanitized would trust remote HTML. Only formatting tags and
 * icon spans survive; every attribute except a safe class / the two font
 * styles replaceText emits is dropped, and script-ish elements are removed
 * outright (not unwrapped). */
const SAFE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'BR', 'P', 'SPAN', 'DIV', 'SUP'])
const DROP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'LINK',
  'META',
  'FORM',
  'INPUT',
  'BUTTON',
  'SVG',
  'MATH',
])
const SAFE_STYLE =
  /^(font-style|font-weight):(italic|bold|normal|\d{3})(;(font-style|font-weight):(italic|bold|normal|\d{3}))*;?$/i
export function sanitizeCardHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const root = doc.body.firstElementChild
  if (!root) return ''
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      if (DROP_TAGS.has(child.tagName)) {
        child.remove()
        continue
      }
      walk(child)
      if (!SAFE_TAGS.has(child.tagName)) {
        child.replaceWith(...Array.from(child.childNodes))
        continue
      }
      for (const attr of Array.from(child.attributes)) {
        const keep =
          (attr.name === 'class' && /^[a-z0-9-]+$/.test(attr.value)) ||
          (attr.name === 'style' && SAFE_STYLE.test(attr.value.replace(/\s+/g, '')))
        if (!keep) child.removeAttribute(attr.name)
      }
    }
  }
  walk(root)
  return root.innerHTML
}

/* Icon-expanded AND sanitized prose, ready for v-html (issue 7). */
export function cardTextHtml(raw: string | null | undefined): string {
  return raw ? sanitizeCardHtml(replaceText(raw)) : ''
}

/* The localized-text fallback fields, already icon-expanded and HTML-safe to
 * render with v-html. Empty strings mean "nothing to show". Callers guard on
 * their own image being non-localized before asking for these. */
export interface DbCardPreview {
  name: string
  typeName: string
  factionName: string
  factionCode: string
  traits: string
  text: string
  flavor: string
  customizationText: string
}

export function emptyDbCardPreview(): DbCardPreview {
  return {
    name: '',
    typeName: '',
    factionName: '',
    factionCode: '',
    traits: '',
    text: '',
    flavor: '',
    customizationText: '',
  }
}

const getCardName = (dbCard: ArkhamDBCard, needBack: boolean): string | null => {
  if (dbCard.name === dbCard.real_name) return null
  let name =
    (needBack
      ? dbCard.double_sided
        ? dbCard.back_name || dbCard.name
        : dbCard.back_name
      : dbCard.name) || null
  if (!name) return null
  if (!needBack && dbCard.subname) name = `${name}: ${dbCard.subname}`
  if ((dbCard.xp || 0) > 0) name = `${name} (${dbCard.xp})`
  if (dbCard.is_unique) name = `*${name}`
  return name
}

const getCardTypeName = (dbCard: ArkhamDBCard): string | null => {
  const t = dbCard.type_name || null
  return t ? replaceText(t) : null
}

const getCardFactionName = (dbCard: ArkhamDBCard): string | null => {
  const t = dbCard.faction_name || null
  return t ? replaceText(t) : null
}

const getCardFactionCode = (dbCard: ArkhamDBCard): string | null => dbCard.faction_code || null

const getCardTraits = (dbCard: ArkhamDBCard, needBack: boolean): string | null =>
  (needBack
    ? dbCard.double_sided
      ? dbCard.back_traits || dbCard.traits
      : dbCard.back_traits
    : dbCard.traits) || null

const getCardText = (dbCard: ArkhamDBCard, needBack: boolean): string | null => {
  const t = needBack ? dbCard.back_text || null : dbCard.text || null
  return t ? replaceText(t) : null
}

const getCardFlavor = (dbCard: ArkhamDBCard, needBack: boolean): string | null => {
  const t = needBack ? dbCard.back_flavor || null : dbCard.flavor || null
  return t ? replaceText(t) : null
}

const getCardCustomizationText = (dbCard: ArkhamDBCard): string | null =>
  replaceText(dbCard.customization_text || '')

export function dbCardPreview(
  dbCard: ArkhamDBCard,
  needBack: boolean,
  tabooSuffix: string | undefined,
): DbCardPreview {
  const name = getCardName(dbCard, needBack)
  return {
    name: name ? `${tabooSuffix ? '[Taboo] ' : ''}${name}` : '',
    typeName: getCardTypeName(dbCard) ?? '',
    factionName: getCardFactionName(dbCard) ?? '',
    factionCode: getCardFactionCode(dbCard) ?? '',
    traits: getCardTraits(dbCard, needBack) ?? '',
    text: getCardText(dbCard, needBack) ?? '',
    flavor: getCardFlavor(dbCard, needBack) ?? '',
    customizationText: getCardCustomizationText(dbCard) ?? '',
  }
}
