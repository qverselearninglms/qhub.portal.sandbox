import {
  GO_LIVE_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
  TEST_REGISTRATION_RING,
  SHORT_NAME_ANCHOR,
} from "@/modules/institutions/drawer/go-live-anchors"
import type { GoLiveJump } from "@/modules/institutions/drawer/go-live-jumps"

/**
 * B206 §3 and §4 — PERFORMING A JUMP, as DOM work rather than React state.
 *
 * ===================================================================
 * WHY THE RING IS SET ON THE ELEMENT INSTEAD OF RENDERED
 * ===================================================================
 * B207 ask 3: "swap its resting box-shadow for `0 0 0 2px var(--accent)`,
 * transition `box-shadow .3s`, and restore the resting value after about
 * 1.9 s. The resting value is whatever the element ships with."
 *
 * "Whatever the element ships with" is the operative clause. The two targets
 * rest differently — `ShortNameCard`'s section is flat, row 13's field row has
 * no shadow either, and a third target could have `var(--shadow-card)` — so
 * the restore has to READ the resting value rather than name one. Rendering
 * the ring from React state would instead mean each target hard-coding what it
 * returns to, which is three places to get wrong and one more prop to thread
 * through two components that have no other reason to know about go-live.
 *
 * NOT an outline: `focus-ring.test.ts` bans every inline `outline:` in this
 * module and pins the count at zero. B206 §4 said "outline" loosely; B207 ask
 * 3 settles it as box-shadow, which is what the canvas draws.
 *
 * ===================================================================
 * NO SMOOTH SCROLLING, ANYWHERE
 * ===================================================================
 * B187 ruled the action and not a motion, and B207 ask 5 declined to reopen
 * it: "No `behavior: 'smooth'`, anywhere in B206." Both jumps are instant,
 * like `openSettlementTerms` beside them. The ring is the only motion, and it
 * is a state change rather than a scroll animation.
 */

/** How long the ring stays up. The canvas's 1900ms. */
export const RING_MS = 1900

/** The ring itself. */
export const RING = "0 0 0 2px var(--accent)"

/**
 * Which element gets the ring for a jump that stays on Overview, which is not
 * always the one that gets scrolled to — see `TEST_REGISTRATION_RING`.
 */
export function ringTargetFor(anchor: string): string {
  return anchor === TEST_REGISTRATION_ANCHOR ? TEST_REGISTRATION_RING : anchor
}

/**
 * Put the ring on, and take it off again.
 *
 * Returns the timer id so a caller can cancel it; returns null when there is
 * nothing to ring, which is the ordinary case for a card whose read has not
 * landed.
 */
export function flashRing(
  doc: Pick<Document, "getElementById">,
  anchor: string,
  schedule: (fn: () => void, ms: number) => number
): number | null {
  const el = doc.getElementById(ringTargetFor(anchor))

  if (!(el instanceof HTMLElement)) return null

  const resting = el.style.boxShadow

  el.style.boxShadow = RING

  return schedule(() => {
    el.style.boxShadow = resting
  }, RING_MS)
}

/**
 * Scroll an element into view and focus the input inside it, if there is one.
 *
 * The focus is `preventScroll`, because the scroll above has already put the
 * element where it should be and letting focus scroll again lands somewhere
 * else — the canvas does the same.
 */
export function revealAndFocus(el: HTMLElement): void {
  el.scrollIntoView({ block: "start" })

  const field = el.querySelector("input")

  if (field instanceof HTMLInputElement) field.focus({ preventScroll: true })
}

/**
 * Run `fn` once the element appears, or give up.
 *
 * B207 ask 7: "Scroll when the element appears, not on a fixed delay … If the
 * card never appears (its read failed), stay at the top of the tab with the
 * banner showing, and log nothing to the user."
 *
 * A FIXED DELAY IS THE BUG THIS AVOIDS. The canvas waits 60ms, which is fine
 * for seeded data and wrong for a card that paints after a network read — and
 * the cards two of these rows land on both render nothing until their own read
 * resolves. Bounded, so a card that never comes back cannot leave a timer
 * running for the life of the drawer.
 */
export function whenPresent(
  doc: Pick<Document, "getElementById">,
  id: string,
  fn: (el: HTMLElement) => void,
  schedule: (cb: () => void, ms: number) => number,
  tries = 20,
  everyMs = 25
): void {
  const attempt = (left: number) => {
    const el = doc.getElementById(id)

    if (el instanceof HTMLElement) {
      fn(el)
      return
    }

    if (left > 0) schedule(() => attempt(left - 1), everyMs)
  }

  attempt(tries)
}

/** Where "← Back to checklist" returns to. */
export function backToChecklist(
  doc: Pick<Document, "getElementById">,
  schedule: (fn: () => void, ms: number) => number
): void {
  whenPresent(
    doc,
    GO_LIVE_ANCHOR,
    (el) => el.scrollIntoView({ block: "start" }),
    schedule
  )
}

/**
 * ASK 6's FOURTH CLEAR — the school changed under the banner.
 *
 * The drawer is REUSED across schools: its call site renders it under
 * `openId !== null` with no `key`, so switching the open school does not
 * remount it and does not reset its state. A banner raised for one school
 * would therefore hang over another's tab, naming a row that is not theirs
 * and offering a way back to a checklist that has moved on.
 *
 * A guard rather than an effect, so there is no frame in which the wrong
 * banner is on screen, and nothing to clean up.
 */
export function visibleBanner<T extends { schoolId: number }>(
  origin: T | null,
  schoolId: number
): T | null {
  if (origin === null) return null

  return origin.schoolId === schoolId ? origin : null
}

/** True when this jump stays on the tab the checklist is already on. */
export function staysHere(jump: GoLiveJump): boolean {
  return jump.sameTab === true
}

export { SHORT_NAME_ANCHOR, TEST_REGISTRATION_ANCHOR, GO_LIVE_ANCHOR }
