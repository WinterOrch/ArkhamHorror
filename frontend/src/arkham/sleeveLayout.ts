/* WP17 ISSUE-6: batched sleeve-label sizing.
 *
 * Root cause of the ~9s confirm block: every tile measured its label in its
 * own mounted hook (getComputedStyle + offsetWidth + scrollWidth) and then
 * WROTE lab.style.width, so 857 tiles interleaved reads and writes => one
 * forced synchronous layout PER TILE (O(n^2) style/layout work, profiled at
 * 4.6s self time in syncLabClamp + 3.0s native layout).
 *
 * The scheduler collects entries and flushes once per animation frame in two
 * phases: ALL reads first (one layout at the first read, the rest clean),
 * then ALL writes (state flags only, no geometry reads afterwards). One
 * window resize listener replaces the per-tile listeners. Label WIDTH is
 * pure CSS (max-content + clearance cap + inner max-width), so no per-tile
 * inline width writes remain. Mobile labels wrap full-width (WP17 ISSUE-7)
 * and skip measurement entirely. */

export interface LabEntry {
  lab: HTMLElement
  text: HTMLElement
  setClamped: (v: boolean) => void
}

const entries = new Set<LabEntry>()
/* WP17 ISSUE-6: visibility tracked by IntersectionObserver, never by
   per-flush getBoundingClientRect (that forced a layout per offscreen bag). */
const visibleLabs = new Set<LabEntry>()
let io: IntersectionObserver | null = null
function observer() {
  if (io || typeof IntersectionObserver === 'undefined') return io
  io = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        const entry = [...entries].find((x) => x.lab === e.target)
        if (!entry) continue
        if (e.isIntersecting) visibleLabs.add(entry)
        else visibleLabs.delete(entry)
      }
      scheduleLabFlush()
    },
    { rootMargin: '160px' },
  )
  return io
}
let scheduled = false
let listening = false
const mobileMql = typeof window !== 'undefined' ? window.matchMedia('(max-width: 800px)') : null

function flush() {
  scheduled = false
  const list = [...entries]
  if (!list.length) return
  const mobile = mobileMql?.matches ?? false
  /* phase 1: reads only (one layout at the first read, the rest clean).
     Desktop width is pure CSS (width:max-content + cap + inner max-width),
     so the only measurement left is the vertical pen clamp. */
  const plan: { entry: LabEntry; clamped: boolean }[] = []
  for (const entry of list) {
    const { lab, text } = entry
    if (!lab.isConnected) {
      entries.delete(entry)
      continue
    }
    /* offscreen bags skip measurement entirely (content-visibility already
       skips their layout); the observer re-schedules on scroll. */
    if (!mobile && !visibleLabs.has(entry)) continue
    plan.push({ entry, clamped: !mobile && text.scrollHeight > text.clientHeight + 3 })
  }
  /* phase 2: writes only (state flags, no geometry reads afterwards) */
  for (const { entry, clamped } of plan) entry.setClamped(clamped)
}

export function scheduleLabFlush() {
  if (scheduled) return
  scheduled = true
  /* WP18 P0: own task, never stacked into the mount frame's longtask */
  setTimeout(flush, 0)
}

export function registerLab(entry: LabEntry) {
  entries.add(entry)
  observer()?.observe(entry.lab)
  if (!listening && typeof window !== 'undefined') {
    listening = true
    window.addEventListener('resize', scheduleLabFlush)
    mobileMql?.addEventListener('change', scheduleLabFlush)
  }
  scheduleLabFlush()
}

export function unregisterLab(entry: LabEntry) {
  entries.delete(entry)
  visibleLabs.delete(entry)
  io?.unobserve(entry.lab)
}

/* test hook: how many labels are currently registered */
export function labEntryCount() {
  return entries.size
}
/* WP17/WP18 P0: progressive decoration, visibility-driven. Only bags that
   actually enter the viewport pay for the gradient/clip-path paint, and they
   upgrade in small rAF batches so no single task exceeds the 200ms anchor.
   Offscreen bags stay plain until scrolled into view (content-visibility
   already skips their layout). */
const decorQueue: (() => void)[] = []
let decorScheduled = false
let decorIo: IntersectionObserver | null = null
const decorPending = new Map<Element, () => void>()
function flushDecor() {
  decorScheduled = false
  const batch = decorQueue.splice(0, 4)
  for (const cb of batch) cb()
  if (decorQueue.length) scheduleDecor()
}
export function scheduleDecor() {
  if (decorScheduled) return
  decorScheduled = true
  /* WP18 P0: own task, separate from the mount slice */
  setTimeout(flushDecor, 0)
}
function decorObserver() {
  if (decorIo || typeof IntersectionObserver === 'undefined') return decorIo
  decorIo = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue
        const cb = decorPending.get(e.target)
        if (!cb) continue
        decorPending.delete(e.target)
        decorIo?.unobserve(e.target)
        decorQueue.push(cb)
      }
      scheduleDecor()
    },
    { rootMargin: '120px' },
  )
  return decorIo
}
export function registerDecor(el: Element, cb: () => void) {
  decorPending.set(el, cb)
  decorObserver()?.observe(el)
}
export function unregisterDecor(el: Element) {
  decorPending.delete(el)
  decorIo?.unobserve(el)
}
