/* WP19 S0 — diorama messages.
 *
 * Kept OUT of locales/en.ts on purpose: that file is paid for by every cold
 * load, and the diorama is a lazy, opt-in view. These few keys are merged when
 * the view mounts, through the same mergeMessages pipeline the campaign scopes
 * use.
 *
 * Terminology follows the existing corpus, it does not invent a new spelling:
 * a location is 翻开 / 未翻开 (zh-cn/log.json:95 locationRevealed,
 * zh-cn/label.json:363 costToEnterUnrevealed), not 揭示.
 */
import { mergeMessages } from '@/locales/i18n'

export const DIORAMA_MESSAGES: Record<string, { diorama: Record<string, string> }> = {
  en: {
    diorama: {
      unrevealed: 'Unrevealed',
      unrevealedRule:
        'This location is not revealed yet. Its face, clues and traits stay hidden until it is revealed.',
      investigation: 'Investigation',
      combat: 'Combat',
    },
  },
  'zh-cn': {
    diorama: {
      unrevealed: '未翻开',
      unrevealedRule: '该地点尚未翻开。其牌面、线索与特性在翻开前保持隐藏。',
      investigation: '调查',
      combat: '战斗',
    },
  },
}

let installed = false

/* Idempotent: the view may mount many times (enter/exit cycles are a measured
 * anchor), and merging twice must not duplicate or drift the messages. */
export function installDioramaMessages(): void {
  if (installed) return
  for (const [locale, messages] of Object.entries(DIORAMA_MESSAGES)) {
    mergeMessages(locale, messages)
  }
  installed = true
}

/* Test seam: lets a harness re-install after creating a fresh i18n instance. */
export function resetDioramaMessages(): void {
  installed = false
}
