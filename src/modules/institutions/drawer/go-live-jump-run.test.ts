// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  RING,
  flashRing,
  ringTargetFor,
  revealAndFocus,
  whenPresent,
} from "@/modules/institutions/drawer/go-live-jump-run"
import {
  SHORT_NAME_ANCHOR,
  TEST_REGISTRATION_ANCHOR,
  TEST_REGISTRATION_RING,
} from "@/modules/institutions/drawer/go-live-anchors"

/**
 * The scheduler is injected rather than faked globally, so every case runs the
 * callback when IT chooses and nothing depends on a real clock.
 */
const laterCalls: Array<{ fn: () => void; ms: number }> = []
const later = (fn: () => void, ms: number) => {
  laterCalls.push({ fn, ms })
  return laterCalls.length
}
const runAllScheduled = () => {
  /*
   * BOUNDED, and the bound is load-bearing rather than defensive.
   *
   * A callback may schedule another round — `whenPresent` does, that is its
   * retry — so draining this naively is a `while` loop over work the code
   * under test controls. When a mutant removed the retry cap, this harness
   * span forever and the suite HUNG instead of failing: a ten-minute wait
   * and no verdict. A test that cannot fail quickly is barely a test.
   */
  for (let round = 0; round < 200; round += 1) {
    if (laterCalls.length === 0) return

    const batch = laterCalls.splice(0, laterCalls.length)
    for (const c of batch) c.fn()
  }

  throw new Error(
    "scheduled work never drained — the retry is unbounded, so a card that " +
      "never appears would retry for the life of the drawer"
  )
}

beforeEach(() => {
  document.body.innerHTML = ""
  laterCalls.length = 0
})

describe("B207 ask 4 · which element gets the ring", () => {
  it("rings row 13's field row, not the box it scrolls to", () => {
    // "A ring on a box-less div reads as nothing, so ring its input and
    // Check button row instead."
    expect(ringTargetFor(TEST_REGISTRATION_ANCHOR)).toBe(TEST_REGISTRATION_RING)
    expect(ringTargetFor(TEST_REGISTRATION_ANCHOR)).not.toBe(
      TEST_REGISTRATION_ANCHOR
    )
  })

  it("rings row 2's card itself, which is a real box", () => {
    expect(ringTargetFor(SHORT_NAME_ANCHOR)).toBe(SHORT_NAME_ANCHOR)
  })
})

describe("B207 ask 3 · the flash", () => {
  it("puts the ring on and takes it off again", () => {
    const el = document.createElement("div")
    el.id = SHORT_NAME_ANCHOR
    document.body.append(el)

    flashRing(document, SHORT_NAME_ANCHOR, later)
    expect(el.style.boxShadow).toBe(RING)

    runAllScheduled()
    expect(el.style.boxShadow).not.toBe(RING)
  })

  it("restores whatever the element was resting at, not a fixed value", () => {
    /*
     * ASK 3: "restore the resting value … whatever the element ships with:
     * `none` when it has none." The two targets rest differently — row 2's
     * card is flat, a card with `var(--shadow-card)` would not be — so a
     * restore that named one value would strip the shadow off the other and
     * leave it stripped. Asserted with a resting shadow precisely because the
     * shipped targets have none: a test that only ever restored "" would pass
     * against that bug.
     */
    const el = document.createElement("div")
    el.id = SHORT_NAME_ANCHOR
    el.style.boxShadow = "var(--shadow-card)"
    document.body.append(el)

    flashRing(document, SHORT_NAME_ANCHOR, later)
    expect(el.style.boxShadow).toBe(RING)

    runAllScheduled()
    expect(el.style.boxShadow).toBe("var(--shadow-card)")
  })

  it("does nothing, and schedules nothing, when the target is absent", () => {
    expect(flashRing(document, SHORT_NAME_ANCHOR, later)).toBeNull()
    expect(laterCalls).toHaveLength(0)
  })
})

describe("B207 ask 7 · scrolling when the element appears", () => {
  it("acts at once when the element is already there", () => {
    const el = document.createElement("div")
    el.id = SHORT_NAME_ANCHOR
    document.body.append(el)

    const seen = vi.fn()
    whenPresent(document, SHORT_NAME_ANCHOR, seen, later)

    expect(seen).toHaveBeenCalledTimes(1)
    expect(laterCalls).toHaveLength(0)
  })

  it("waits for a card that paints after its read lands", () => {
    /*
     * The real case this exists for: two of these destinations render nothing
     * until their own query resolves. A fixed delay lands on an empty tab on
     * a slow morning — the canvas's 60ms is fine for seeded data and wrong
     * here.
     */
    const seen = vi.fn()
    whenPresent(document, SHORT_NAME_ANCHOR, seen, later)

    expect(seen).not.toHaveBeenCalled()
    expect(laterCalls.length).toBeGreaterThan(0)

    const el = document.createElement("div")
    el.id = SHORT_NAME_ANCHOR
    document.body.append(el)

    runAllScheduled()
    expect(seen).toHaveBeenCalledTimes(1)
  })

  it("gives up rather than retrying for the life of the drawer", () => {
    // "If the card never appears (its read failed), stay at the top of the tab
    // with the banner showing, and log nothing to the user."
    const seen = vi.fn()
    whenPresent(document, SHORT_NAME_ANCHOR, seen, later, 3, 10)

    runAllScheduled()

    expect(seen).not.toHaveBeenCalled()
    expect(laterCalls).toHaveLength(0)
  })
})

describe("B206 §4 · focusing the field once there", () => {
  it("focuses the input inside the target", () => {
    const box = document.createElement("div")
    const input = document.createElement("input")
    box.append(input)
    document.body.append(box)
    box.scrollIntoView = vi.fn()

    revealAndFocus(box)

    expect(document.activeElement).toBe(input)
    expect(box.scrollIntoView).toHaveBeenCalledWith({ block: "start" })
  })

  it("never scrolls smoothly, because B187 ruled the action and not a motion", () => {
    const box = document.createElement("div")
    document.body.append(box)
    box.scrollIntoView = vi.fn()

    revealAndFocus(box)

    const arg = (
      box.scrollIntoView as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0]?.[0] as Record<string, unknown>

    expect(arg).not.toHaveProperty("behavior")
  })

  it("is happy with a target that has no field to focus", () => {
    const box = document.createElement("div")
    document.body.append(box)
    box.scrollIntoView = vi.fn()

    expect(() => revealAndFocus(box)).not.toThrow()
  })
})
