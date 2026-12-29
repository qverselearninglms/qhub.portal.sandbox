// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  FEES_PENDING,
  FEES_TOO_MANY,
  FEES_UNKNOWN,
  FEES_UNREACHABLE,
  ReviewFees,
} from "@/modules/registration-form/public/ReviewFees"
import type {
  Quote,
  QuoteOutcome,
  QuotedFee,
} from "@/modules/registration-form/public/quote-client"

/**
 * WHAT THE REVIEW STEP SHOWS ABOUT MONEY, MOUNTED — S9B.8.
 *
 * MOST OF THIS IS ABOUT THE STATES THE CANVAS DOES NOT DRAW. Its own quote is
 * a function call that cannot fail; a real one is asked over a network, of a
 * rate-limited endpoint, and can answer that it could not work the figures
 * out. The one thing none of those states may do is read as "nothing to pay".
 */
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const fee = (over: Partial<QuotedFee> = {}): QuotedFee => ({
  feeTypeId: 1,
  name: "Registration fee",
  amount: "7500.00",
  amountMinor: 750000,
  baseMinor: 750000,
  dueDate: "2026-11-15",
  stage: "form",
  destination: "SCHOOL",
  adjustments: [],
  ...over,
})

const quote = (over: Partial<Quote> = {}): Quote => ({
  quotable: true,
  version: 3,
  assumed: false,
  /*
   * NULL BY DEFAULT — B219 §30. A quote with no dimensions is the honest base
   * for these cases: none of them is about the contract line, so a fixture
   * that invented a faculty would make every one of them assert against a
   * state the server did not report.
   */
  pricedFor: null,
  fees: [fee()],
  payees: [
    {
      destination: "SCHOOL",
      position: 1,
      of: 1,
      total: "7500.00",
      totalMinor: 750000,
    },
  ],
  code: { verdict: "CODE_EMPTY", usable: false },
  ...over,
})

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = (
  outcome: QuoteOutcome | null,
  onCode: (code: string | null) => void = () => undefined,
  code = ""
) => {
  act(() => {
    root.render(
      <ReviewFees
        outcome={outcome}
        short="KASU"
        code={code}
        onCode={onCode}
        busy={false}
      />
    )
  })
}

const buttonSaying = (text: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find(
    (each) => each.textContent?.trim() === text
  )

  if (found === undefined) {
    throw new Error(`no button saying "${text}"`)
  }

  return found as HTMLButtonElement
}

describe("the fee card", () => {
  it("lists the fees and what they come to", () => {
    mount({ ok: true, quote: quote() })

    expect(host.textContent).toContain("Fees")
    expect(host.textContent).toContain("Raised as soon as you submit")
    expect(host.textContent).toContain("Registration fee")
    expect(host.textContent).toContain("₦7,500")
    expect(host.textContent).toContain("Due now")
  })

  it("shows what a discount took off", () => {
    mount({
      ok: true,
      quote: quote({
        fees: [
          fee({
            amount: "6750.00",
            amountMinor: 675000,
            adjustments: [
              { kind: "code", label: "EARLY10", amountMinor: -75000 },
            ],
          }),
        ],
      }),
    })

    expect(host.textContent).toContain("₦7,500 · EARLY10 −₦750")
  })

  it("says so when submitting bills nothing", () => {
    mount({ ok: true, quote: quote({ fees: [], payees: [] }) })

    expect(host.textContent).toContain("Nothing to pay when you submit.")
    expect(host.textContent).not.toContain("Due now")
  })

  /**
   * A SCHOOL IS QUOTED FROM THE STANDARD CONTRACT until its bursary publishes
   * its own terms, and the student is told rather than shown figures that may
   * move.
   */
  it("says whose figures these are when they are not the school's own", () => {
    mount({ ok: true, quote: quote({ assumed: true }) })

    expect(host.textContent).toContain(
      "Fees shown from the standard contract — KASU's contract isn't published yet."
    )
  })

  it("says nothing about the contract when the school has published one", () => {
    mount({ ok: true, quote: quote({ assumed: false }) })

    expect(host.textContent).not.toContain("standard contract")
  })
})

describe("the states the canvas does not draw", () => {
  it("says it is working the figures out while it waits", () => {
    mount(null)

    expect(host.textContent).toContain(FEES_PENDING)
  })

  /**
   * `quotable` FALSE IS NOT "NOTHING TO PAY". Drawing an empty fee list here
   * would tell a student they owe nothing when the server simply could not
   * say.
   */
  it("does not draw an empty list when the server could not work them out", () => {
    mount({ ok: true, quote: quote({ quotable: false, fees: [], payees: [] }) })

    expect(host.textContent).toContain(FEES_UNKNOWN)
    expect(host.textContent).not.toContain("Nothing to pay when you submit.")
    expect(host.textContent).not.toContain("Due now")
  })

  it("says the asking failed without saying anything about what is owed", () => {
    mount({ ok: false, kind: "unreachable" })

    expect(host.textContent).toContain(FEES_UNREACHABLE)
    expect(host.textContent).not.toContain("Nothing to pay when you submit.")
  })

  /** The shared rate budget makes this reachable rather than theoretical. */
  it("tells being asked too often apart from an outage", () => {
    mount({ ok: false, kind: "too-many", retryAfterSeconds: 240 })

    expect(host.textContent).toContain(FEES_TOO_MANY)
    expect(host.textContent).not.toContain(FEES_UNREACHABLE)
  })

  /**
   * A REFUSAL IS THE WHOLE FORM'S NEWS, NOT THE FEE CARD'S. The window
   * closing is drawn as the page's own banner, and a second sentence about it
   * under "Fees" would be the same news twice.
   */
  it("leaves a refusal to the page's own banner", () => {
    mount({ ok: false, kind: "refused", code: "CLOSED" })

    expect(host.textContent).toContain("Fees")
    expect(host.textContent).not.toContain(FEES_UNREACHABLE)
    expect(host.textContent).not.toContain(FEES_UNKNOWN)
    expect(host.textContent).not.toContain("CLOSED")
  })
})

describe("the discount code box", () => {
  const type = (value: string) => {
    const input = host.querySelector("input")

    if (input === null) {
      throw new Error("no code box")
    }

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set

      setter?.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  it("asks for the code in capitals, whatever was typed", () => {
    const onCode = vi.fn()

    mount({ ok: true, quote: quote() }, onCode)
    type("early10")
    act(() => buttonSaying("Apply").click())

    expect(onCode).toHaveBeenCalledWith("EARLY10")
  })

  it("trims what the student typed", () => {
    const onCode = vi.fn()

    mount({ ok: true, quote: quote() }, onCode)
    type("  early10  ")
    act(() => buttonSaying("Apply").click())

    expect(onCode).toHaveBeenCalledWith("EARLY10")
  })

  /** Once applied, the button takes it off rather than applying it again. */
  it("offers to remove a code that was applied", () => {
    const onCode = vi.fn()

    mount(
      {
        ok: true,
        quote: quote({ code: { verdict: "CODE_OK", usable: true } }),
      },
      onCode,
      "EARLY10"
    )

    act(() => buttonSaying("Remove").click())

    expect(onCode).toHaveBeenCalledWith(null)
  })

  it("names the fees a live code reduced", () => {
    mount(
      {
        ok: true,
        quote: quote({
          code: { verdict: "CODE_OK", usable: true },
          fees: [
            fee({
              adjustments: [
                { kind: "code", label: "EARLY10", amountMinor: -75000 },
              ],
            }),
          ],
        }),
      },
      () => undefined,
      "EARLY10"
    )

    expect(host.textContent).toContain("EARLY10 applied to Registration fee.")
  })

  it("says nothing about a code nobody typed", () => {
    mount({ ok: true, quote: quote() })

    expect(host.textContent).not.toContain("applied")
    expect(host.textContent).not.toContain("wasn't applied")
  })
})

describe("the contract line (B219 §30)", () => {
  const priced = {
    state: "Kaduna",
    faculty: "Science",
    level: "100 Level",
    programmeType: "Degree",
  }

  it("names the contract version and what it priced for", () => {
    mount({ ok: true, quote: quote({ pricedFor: priced }) })

    expect(host.textContent).toContain(
      "From KASU's fee contract v3 \u00b7 for a Kaduna indigene, Science, 100 Level:"
    )
  })

  /*
   * §30: "It isn't shown as an empty heading." A form that asks none of the
   * three questions prices without them, and the line is absent rather than
   * drawn with gaps.
   */
  it("is absent when the server reported no dimensions", () => {
    mount({ ok: true, quote: quote({ pricedFor: null }) })

    expect(host.textContent).not.toContain("fee contract v")
  })

  it("is absent when every dimension is null", () => {
    mount({
      ok: true,
      quote: quote({
        pricedFor: {
          state: null,
          faculty: null,
          level: null,
          programmeType: null,
        },
      }),
    })

    expect(host.textContent).not.toContain("fee contract v")
  })

  /*
   * DROPPED, NOT PRINTED EMPTY. An applicant who has answered their state but
   * not yet reached faculty gets the part that is true.
   */
  it("drops the parts whose answers are missing", () => {
    mount({
      ok: true,
      quote: quote({ pricedFor: { ...priced, faculty: null, level: null } }),
    })

    expect(host.textContent).toContain(
      "From KASU's fee contract v3 \u00b7 for a Kaduna indigene:"
    )
  })

  /*
   * NOT WITH THE ASSUMED DISCLAIMER. There is no contract version of this
   * school's to cite when the figures come from the standard contract, and the
   * warn line already says why.
   */
  it("is absent while the figures come from the standard contract", () => {
    mount({ ok: true, quote: quote({ assumed: true, pricedFor: priced }) })

    expect(host.textContent).not.toContain("fee contract v")
    expect(host.textContent).toContain("standard contract")
  })
})
