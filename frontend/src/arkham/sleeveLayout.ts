/* WP17/WP18 P0: batched sleeve-label sizing + progressive decoration.
 *
 * Root cause of the ~9s confirm block (WP17): every tile measured its label in
 * its own mounted hook (getComputedStyle + offsetWidth + scrollWidth) and then
 * WROTE lab.style.width, so 857 tiles interleaved reads and writes => one
 * forced synchronous layout PER TILE (O(n^2)).
 *
 * The scheduler collects entries and flushes in two phases: ALL reads first
 * (one layout at the first read, the rest clean), then ALL writes (state flags
 * only). Label WIDTH is pure CSS (max-content + clearance cap + inner
 * max-width); mobile labels wrap full-width (WP17 ISSUE-7) and skip reads.
 *
 * WP18 P0: IntersectionObserver per tile was tried and reverted -- with
 * content-visibility:auto, observing 1200+ targets made the browser compute
 * intersections (and force layout) per tile, inflating the mount patch from
 * ~3ms to ~20ms per tile on prod. Visibility is now handled by a debounced
 * flush on mount-settle / resize / scroll, and decoration upgrades in small
 * setTimeout batches that own their tasks (never stacked into a mount slice).
 */

export interface LabEntry {
  lab: HTMLElement
  text: HTMLElement
  setClamped: (v: boolean) => void
}

const entries = new Set<LabEntry>()
let scheduled = false
let listening = false
let settleHandle: ReturnType<typeof setTimeout> | null = null
const mobileMql = typeof window !== 'undefined' ? window.matchMedia('(max-width: 800px)') : null

function flush() {
  scheduled = false
  const list = [...entries]
  if (!list.length) return
  const mobile = mobileMql?.matches ?? false
  /* phase 1: reads only (one layout at the first read, the rest clean) */
  const plan: { entry: LabEntry; clamped: boolean }[] = []
  for (const entry of list) {
    const { lab, text } = entry
    if (!lab.isConnected) {
      entries.delete(entry)
      continue
    }
    plan.push({ entry, clamped: !mobile && text.scrollHeight > text.clientHeight + 3 })
  }
  /* phase 2: writes only (state flags, no geometry reads afterwards) */
  for (const { entry, clamped } of plan) entry.setClamped(clamped)
}

export function scheduleLabFlush() {
  if (scheduled) return
  scheduled = true
  setTimeout(flush, 0)
}

/* coalesce the per-tile registrations into ONE flush after the mount settles */
function scheduleSettleFlush() {
  if (settleHandle) clearTimeout(settleHandle)
  settleHandle = setTimeout(() => {
    settleHandle = null
    scheduleLabFlush()
  }, 250)
}

export function registerLab(entry: LabEntry) {
  entries.add(entry)
  if (!listening && typeof window !== 'undefined') {
    listening = true
    window.addEventListener('resize', scheduleLabFlush)
    window.addEventListener('scroll', scheduleLabFlush, { passive: true })
    mobileMql?.addEventListener('change', scheduleLabFlush)
  }
  scheduleSettleFlush()
}

export function unregisterLab(entry: LabEntry) {
  entries.delete(entry)
}

/* test hook: how many labels are currently registered */
export function labEntryCount() {
  return entries.size
}

/* Progressive decoration: bags upgrade in small batches, each batch its own
   task, so no single longtask pays for hundreds of gradient/clip-path bags. */
const decorQueue: (() => void)[] = []
let decorScheduled = false
function flushDecor() {
  decorScheduled = false
  const batch = decorQueue.splice(0, 16)
  for (const cb of batch) cb()
  if (decorQueue.length) scheduleDecor()
}
export function scheduleDecor() {
  if (decorScheduled) return
  decorScheduled = true
  setTimeout(flushDecor, 0)
}
export function registerDecor(_el: Element, cb: () => void) {
  decorQueue.push(cb)
  scheduleDecor()
}
export function unregisterDecor(_el: Element) {
  /* queued callbacks are idempotent (they only flip a ref on a live tile) */
}