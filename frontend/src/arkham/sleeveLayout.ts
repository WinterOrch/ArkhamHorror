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
  requestAnimationFrame(flush)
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
/* WP17 ISSUE-6: progressive decoration. The bag's gradient/clip-path layers
   are the expensive part of first paint; tiles mount plain and upgrade in
   rAF batches so no single task pays for 857 decorated bags. */
const decorQueue: (() => void)[] = []
let decorScheduled = false
function flushDecor() {
  decorScheduled = false
  /* WP18c F2: ego's 351ms longtask was one 32-bag decor flush (gradient +
     clip-path paint per bag). 8 bags per rAF keeps the upgrade task under the
     200ms anchor; the chain still drains the queue at frame cadence. */
  const batch = decorQueue.splice(0, 8)
  for (const cb of batch) cb()
  if (decorQueue.length) scheduleDecor()
}
export function scheduleDecor() {
  if (decorScheduled) return
  decorScheduled = true
  requestAnimationFrame(flushDecor)
}
export function registerDecor(cb: () => void) {
  decorQueue.push(cb)
  scheduleDecor()
}

/* WP18: tiles unregister on unmount; queued decor callbacks are idempotent. */
export function unregisterDecor(_el: Element) {
  /* no-op: the rAF batch only flips refs on live tiles */
}
