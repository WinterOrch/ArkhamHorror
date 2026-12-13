/* Session-level investigator list cache + portrait prewarm (r9 §3.3 P1, WP11).
 *
 * The code list is static server-side (Investigators.hs notes the anonymous
 * list is constant), so a second picker open costs zero API round-trips, and
 * the builder can warm codes + first-screen thumbs before the user asks.
 * Kept out of the SFC because <script setup> cannot export.
 */
import { fetchInvestigators } from '@/arkham/api'
import { portraitImage, portraitThumb } from '@/arkham/cardImages'

let cachedCodes: string[] | null = null

export async function investigatorCodes(): Promise<string[]> {
  if (cachedCodes) return cachedCodes
  cachedCodes = await fetchInvestigators()
  return cachedCodes
}

/* Best-effort: failures here are silent, the picker reports its own. */
export async function prewarmInvestigatorPicker(count = 12): Promise<void> {
  try {
    const list = await investigatorCodes()
    for (const code of list.slice(0, count)) {
      const thumb = portraitThumb(code)
      const img = new Image()
      img.decoding = 'async'
      img.src = thumb ? thumb.src : portraitImage(code)
    }
  } catch {
    /* prewarm never blocks or errors the UI */
  }
}
