// The HUD panels can be dragged over each other: which one lies on top, and which parts of one still show.

const FRONT = 1000 // the z-index the panels start with

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Every panel on screen, the lowest first. Those that stand in the 3D scene are not part of the pile. */
function pile(): HTMLElement[] {
  const panels = new Set<HTMLElement>()
  document.querySelectorAll('.panel-chrome').forEach((chrome) => {
    const panel = chrome.parentElement
    if (panel && !panel.classList.contains('css3d-panel')) panels.add(panel)
  })
  const z = new Map([...panels].map((panel) => [panel, parseInt(getComputedStyle(panel).zIndex) || 0]))
  // The same z-index: the later one in the page is on top, which is the order they were found in
  return [...panels].sort((a, b) => (z.get(a) ?? 0) - (z.get(b) ?? 0))
}

/** Puts a panel on top of the others. The profile always stays above them. */
export function raisePanel(panel: HTMLElement) {
  const others = pile().filter((p) => p !== panel && (parseInt(getComputedStyle(p).zIndex) || 0) < 2000)
  if ((parseInt(getComputedStyle(panel).zIndex) || 0) >= 2000 || panel.classList.contains('css3d-panel')) return
  const order = [...others, panel]
  order.forEach((p, i) => (p.style.zIndex = String(FRONT - (order.length - 1 - i))))
  window.dispatchEvent(new Event('hud-relayout')) // the drawn boxes are cut to fit the new order
}

function cutOut(from: Box[], hole: Box): Box[] {
  return from.flatMap((r) => {
    const left = Math.max(r.left, hole.left)
    const right = Math.min(r.right, hole.right)
    const top = Math.max(r.top, hole.top)
    const bottom = Math.min(r.bottom, hole.bottom)
    if (left >= right || top >= bottom) return [r]
    return [
      { ...r, bottom: top },
      { ...r, top: bottom },
      { left: r.left, right: left, top, bottom },
      { left: right, right: r.right, top, bottom },
    ].filter((p) => p.right > p.left && p.bottom > p.top)
  })
}

/** For drawing round things in the panels from a layer above them all: returns a function that gives the clip-path
 *  with which a box of `target` only shows where no higher panel lies over it ('' if none does). */
export function coverFinder(): (target: HTMLElement, x: number, y: number, w: number, h: number) => string {
  const panels = pile().filter((panel) => panel.checkVisibility())
  const rects = panels.map((panel) => panel.getBoundingClientRect())
  return (target, x, y, w, h) => {
    const at = panels.findIndex((panel) => panel.contains(target))
    if (at < 0) return ''
    const whole = { left: x - 3, top: y - 3, right: x + w + 3, bottom: y + h + 3 }
    let shown: Box[] = [whole]
    for (const r of rects.slice(at + 1)) shown = cutOut(shown, r)
    if (shown.length === 1 && shown[0] === whole) return ''
    const d = shown.map((r) => `M${r.left - x} ${r.top - y}H${r.right - x}V${r.bottom - y}H${r.left - x}Z`).join('')
    return d ? `path("${d}")` : 'inset(100%)'
  }
}
