// How a panel leaves, and how it folds into its small box and opens again. Without these it would be gone,
// or have its other size, from one frame to the next.
//
// Only opacity and one empty outline are animated. The panel itself is never scaled: other code measures it
// (the drawn boxes, the text that is fitted to it) and would get the size of a moment in between.

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const LEAVE_MS = 180
const MORPH_MS = 320

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const leaving = new WeakSet<HTMLElement>()

/** Fades a panel out, with the box drawn around it, then calls `then`, which takes it off the page. */
export function leavePanel(panel: HTMLElement | null | undefined, then: () => void) {
  if (!panel || calm()) {
    then()
    return
  }
  if (leaving.has(panel)) return
  leaving.add(panel)
  window.dispatchEvent(new CustomEvent('hud-leave', { detail: { panel, ms: LEAVE_MS } }))
  const fade = panel.animate([{ opacity: Number(getComputedStyle(panel).opacity) }, { opacity: 0 }], {
    duration: LEAVE_MS,
    easing: 'ease-out',
    fill: 'forwards',
  })
  // A timer and not the animation's own end: that never comes in a tab in the background
  window.setTimeout(() => {
    then()
    leaving.delete(panel)
    // A panel that is still there after all is shown again
    window.setTimeout(() => fade.cancel(), 100)
  }, LEAVE_MS)
}

/** After a panel changed its size at once: an outline travels from its old place to the new one while the
 *  panel fades in there. `from` is where the panel was before. */
export function morphPanel(panel: HTMLElement, from: DOMRect) {
  if (calm()) return
  const to = panel.getBoundingClientRect()
  if (!from.width || !to.width) return
  const outline = document.createElement('div')
  outline.className = 'panel-morph'
  document.body.appendChild(outline)
  const at = (r: DOMRect) => ({ transform: `translate(${r.left}px, ${r.top}px)`, width: `${r.width}px`, height: `${r.height}px` })
  outline.animate([{ ...at(from), opacity: 1 }, { opacity: 1, offset: 0.6 }, { ...at(to), opacity: 0 }], {
    duration: MORPH_MS,
    easing: EASE,
    fill: 'forwards',
  })
  window.setTimeout(() => outline.remove(), MORPH_MS)
  panel.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, {}], { duration: MORPH_MS, easing: 'ease-out' })
}
