// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest"

/* The drawn deadline is the student's own local clock — see the data suites. */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import { act } from "react"
import { createRoot } from "react-dom/client"

import { OfferCard } from "@/modules/learn/components/accommodation/OfferCard"
import { offerCard } from "@/modules/learn/data/accommodationOffer"
import {
  applicationFixture,
  bedFixture,
} from "@/modules/learn/data/accommodationStates.fixtures"

/**
 * The offer card, MOUNTED.
 *
 * The three things only a mount proves here. That the ring, the figure and the
 * countdown reach the screen. That the canvas-only "Simulate the deadline
 * passing" control is ABSENT, not merely unwired. And that an offer with no
 * pinned price draws neither a ₦0 nor a primary with no label — which is the
 * state the report names, and this is where a guess would show up.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

function render(node: React.ReactElement) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  act(() => createRoot(host).render(node))

  return host
}

const noop = () => {}

const button = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find(
    (candidate) => candidate.textContent === label
  )

/** 19 Oct 14:05 is the deadline; the clock below stands at 06:24 that morning. */
const NOW = new Date("2026-10-19T06:24:00+01:00").getTime()

const card = (over = {}, handlers = {}) =>
  render(
    <OfferCard
      card={offerCard(
        applicationFixture({
          status: "OFFERED",
          expiresAt: "2026-10-19T14:05:00+01:00",
          offerAmountMinor: 12_000_000,
          bed: bedFixture(),
          history: [{ body: "Offered — first choice", at: null }],
          ...over,
        }),
        NOW
      )}
      onAccept={noop}
      onDecline={noop}
      {...handlers}
    />
  )

describe("OfferCard", () => {
  it("draws the pill, the reason, the geometry, the fee and the deadline", () => {
    const host = card()

    expect(host.textContent).toContain("OFFER · 7h 41m left")
    expect(host.textContent).toContain("first choice")
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("Room A104 · Bed B")
    expect(host.textContent).toContain(
      "Block A · En-suite · 2 per room · 2 beds in the room"
    )
    expect(host.textContent).toContain("Hostel fee · this session")
    expect(host.textContent).toContain("₦120,000")
    expect(host.textContent).toContain("Pay by 19 Oct · 14:05")
    expect(host.textContent).toContain(
      "If it isn't paid by the deadline the offer lapses and the bed goes to the next student on the waitlist — you can rejoin the waitlist once."
    )
  })

  /*
   * The 1px `var(--warn)` ring is the card's own, through AccCard's border prop.
   *
   * ASSERTED ON THE COLOUR LONGHAND. happy-dom re-serialises the `border`
   * shorthand into longhands and mis-assigns a custom property across them, so
   * `style.border` comes back as "1px solid" with the colour gone. The width,
   * the style and the colour are all still in the attribute; `border-color` is
   * the one of the three it lands correctly, and a card drawn without the ring
   * has no `var(--warn)` in its style at all, so this still fails loudly.
   */
  it("wears the warn ring the canvas draws round this one card", () => {
    const outer = card().firstElementChild as HTMLElement

    expect(outer.getAttribute("style")).toContain("border-color: var(--warn)")
    expect(outer.getAttribute("style")).toContain("border: 1px solid")
  })

  it("draws both controls, with the figure in the primary's label", () => {
    const host = card()

    expect(button(host, "Accept & pay ₦120,000")).toBeDefined()
    expect(button(host, "Decline")).toBeDefined()
  })

  it("calls accept and decline from their own controls", () => {
    const onAccept = vi.fn()
    const onDecline = vi.fn()

    const host = card({}, { onAccept, onDecline })

    act(() => {
      button(host, "Accept & pay ₦120,000")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      )
    })
    act(() => {
      button(host, "Decline")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      )
    })

    expect(onAccept).toHaveBeenCalledTimes(1)
    expect(onDecline).toHaveBeenCalledTimes(1)
  })

  /*
   * `acOffer.simLapse` is labelled "canvas-only" in the drawing and mutates the
   * canvas's own store. It is not a control of this product, so it is absent
   * rather than drawn and disabled.
   */
  it("does not draw the canvas-only deadline simulator", () => {
    const host = card()

    expect(host.textContent).not.toContain("Simulate")
    expect(host.textContent).not.toContain("canvas-only")
  })

  /*
   * THE FLOOR CLAUSE IS NOT COMPOSED. `bed.floor` is not served and the canvas
   * derives the floor from the room number, which the API forbids a client to
   * parse. The meta line reads the block alone.
   */
  it("prints the block without a floor clause", () => {
    const host = card()

    expect(host.textContent).toContain("Block A ·")
    expect(host.textContent).not.toContain("floor")
  })

  /*
   * AN UNPINNED OFFER DRAWS NO FIGURE AND NO PRIMARY. ₦0 would put a free bed
   * on a screen, and "Accept & pay" with nothing after it is a label the canvas
   * does not contain. Decline is still live — a student can always refuse.
   */
  it("draws neither ₦0 nor a label-less primary when no price is pinned", () => {
    const host = card({ offerAmountMinor: null })

    expect(host.textContent).not.toContain("₦0")
    expect(host.textContent).not.toContain("Hostel fee · this session")
    expect(host.textContent).not.toContain("Accept & pay")
    expect(button(host, "Decline")).toBeDefined()
    // The rest of the card is still true and still drawn.
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("Pay by 19 Oct · 14:05")
  })

  it("reads a passed deadline in the pill", () => {
    const host = render(
      <OfferCard
        card={offerCard(
          applicationFixture({
            status: "OFFERED",
            expiresAt: "2026-10-19T14:05:00+01:00",
            offerAmountMinor: 12_000_000,
            bed: bedFixture(),
            history: [],
          }),
          new Date("2026-10-20T09:00:00+01:00").getTime()
        )}
        onAccept={noop}
        onDecline={noop}
      />
    )

    expect(host.textContent).toContain("OFFER · deadline passed")
  })

  it("drops a line at a time when the bed is not served", () => {
    const host = card({ bed: null })

    expect(host.textContent).not.toContain("Moremi Hall")
    expect(host.textContent).not.toContain("Room ")
    expect(host.textContent).not.toContain("Block")
    expect(host.textContent).toContain("OFFER · 7h 41m left")
  })
})
