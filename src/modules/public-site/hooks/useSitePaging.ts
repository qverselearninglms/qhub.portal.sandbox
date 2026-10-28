"use client"

import { useCallback, useState } from "react"

/**
 * THE PAGING FOUR SECTIONS DRAW ARROWS FOR — canvas:202, lifted.
 *
 * ===================================================================
 * THE CANVAS'S OWN FUNCTION
 * ===================================================================
 *     const page = (id, arr, per) => {
 *       const n = Math.max(1, Math.ceil(arr.length / per)),
 *             i = ((S.pg[id] || 0) % n + n) % n;
 *       return { list: arr.slice(i * per, i * per + per), prev, next };
 *     };
 *
 * Three properties of it are load-bearing and are kept exactly:
 *
 *   IT WRAPS. The stored index is unbounded — `prev` and `next` only add and
 *   subtract — and the double modulo folds it into range in both directions,
 *   so pressing Previous on the first page lands on the LAST. A clamp would
 *   be a different control: the canvas draws both arrows always enabled, with
 *   no disabled state anywhere on the page, and a clamped pager would leave
 *   one of them dead with nothing drawn to say so.
 *
 *   `Math.max(1, …)` GUARDS THE EMPTY LIST, where `ceil(0 / per)` is 0 and
 *   `x % 0` is `NaN`. One page of nothing, and the arrows still move the index
 *   without ever throwing.
 *
 *   THE WINDOW IS A SLICE AND MAY BE SHORT. The last page of 7 items at 3 per
 *   page holds one. The canvas's grids are `auto-fit`, so a short page
 *   stretches its cards rather than leaving a hole — which is why nothing
 *   pads the list to `per`.
 *
 * ===================================================================
 * WHY THE STATE IS PER COMPONENT
 * ===================================================================
 * The canvas holds one `pg` map keyed by section id (canvas:176) because a
 * single component draws the whole page. Here each section is its own
 * component, so each holds its own index — the same state, in the place that
 * owns it. Nothing is keyed by id, and so no two sections can collide on one.
 *
 * ===================================================================
 * WHY THIS IS CLIENT CODE
 * ===================================================================
 * The arrows are drawn with `onClick` (canvas:111, :120, :140, :151) and the
 * list they change is the section's own body, so the state and the markup it
 * selects cannot be split across a server/client boundary. The page is still
 * server-rendered: the first page of every section is in the HTML, and
 * hydration only attaches the two handlers.
 */

/**
 * HOW MANY CARDS A PAGE HOLDS, per section — canvas:213 and :215.
 *
 * canvas:213: `page(s.id, d.items, s.type === "ann" ? 4 : 3)`, over the three
 * types that share that branch (`news`, `ann`, `training`).
 * canvas:215: `page(s.id, d.items, 1)` — a testimonial at a time.
 *
 * Recorded here, once, rather than as a literal in four components.
 */
export const SITE_PAGE_SIZE = {
  news: 3,
  ann: 4,
  training: 3,
  voices: 1,
} as const

export interface SitePaging<T> {
  /** The current window — `arr.slice(i * per, i * per + per)`. */
  visible: ReadonlyArray<T>
  previous: () => void
  next: () => void
}

export function useSitePaging<T>(
  rows: ReadonlyArray<T>,
  per: number
): SitePaging<T> {
  /** Unbounded, exactly as `S.pg[id]` is. The modulo below folds it. */
  const [index, setIndex] = useState(0)

  const previous = useCallback(() => setIndex((i) => i - 1), [])
  const next = useCallback(() => setIndex((i) => i + 1), [])

  const pages = Math.max(1, Math.ceil(rows.length / per))
  const page = (((index % pages) + pages) % pages) * per

  return { visible: rows.slice(page, page + per), previous, next }
}
