// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"

import { ApplicationsClosed } from "@/modules/learn/components/accommodation/ApplicationsClosed"
import { applicationsClosedText } from "@/modules/learn/data/accommodationClosed"
import type { WireMyCycle } from "@/services/myAccommodationApi"

/**
 * "Applications aren't open", MOUNTED.
 *
 * The card is one heading and one sentence, and both of the things worth
 * proving are about the sentence: that each branch's words reach the screen,
 * and that a sentence the model withholds leaves the heading standing alone
 * rather than rendering "null" or an empty paragraph.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

function render(node: React.ReactElement) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  act(() => createRoot(host).render(node))

  return host
}

const iso = (y: number, m: number, d: number) =>
  new Date(y, m, d, 12).toISOString()

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "closed",
  applicationsOpen: false,
  appOpenAt: iso(2026, 9, 1),
  appCloseAt: iso(2026, 9, 17),
  allocDate: iso(2026, 9, 19),
  checkinFrom: iso(2026, 9, 26),
  checkinTo: iso(2026, 10, 1),
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: {},
  claimableGroups: [],
  levelEligible: true,
  ...over,
})

const mount = (over: Partial<WireMyCycle> = {}) =>
  render(<ApplicationsClosed text={applicationsClosedText(cycle(over))} />)

describe("ApplicationsClosed", () => {
  it("draws the heading and the closed sentence", () => {
    const host = mount()

    expect(host.textContent).toContain("Applications aren't open")
    expect(host.textContent).toContain(
      "Applications for 2026/2027 closed on 17 Oct 2026. Late requests go to the Student Affairs hall office — beds that free up go to the waitlist first."
    )
  })

  it("draws the draft sentence for a cycle that has not opened", () => {
    const host = mount({ phase: "draft" })

    expect(host.textContent).toContain(
      "Applications for 2026/2027 open on 1 Oct 2026."
    )
    expect(host.textContent).not.toContain("hall office")
  })

  /** The canvas's own geometry on the body: 13px var(--txt2) on 1.6. */
  it("sets the drawn type on the sentence", () => {
    const host = mount()
    const body = host.querySelector("div > div:nth-child(2)") as HTMLElement

    expect(body.style.fontSize).toBe("13px")
    expect(body.style.color).toBe("var(--txt2)")
    expect(body.style.lineHeight).toBe("1.6")
    expect(body.style.marginTop).toBe("6px")
  })

  /**
   * The withheld-sentence cases: a null cycle, a cycle with no session name,
   * and a cycle missing its branch's date. The heading is true in all three and
   * stays; nothing is rendered where the sentence would have been.
   */
  it("draws the heading alone when the sentence cannot be composed", () => {
    for (const text of [
      applicationsClosedText(null),
      applicationsClosedText(cycle({ session: null })),
      applicationsClosedText(cycle({ appCloseAt: null })),
    ]) {
      const host = render(<ApplicationsClosed text={text} />)

      expect(host.textContent).toBe("Applications aren't open")
      expect(host.textContent).not.toContain("null")
    }
  })
})
