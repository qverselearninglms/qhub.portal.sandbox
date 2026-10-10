// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest"

/* The drawn dates are the student's own local clock — see the data suites. */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import { act } from "react"
import { createRoot } from "react-dom/client"

import { ApplicationSteps } from "@/modules/learn/components/accommodation/ApplicationSteps"
import { TrackerCard } from "@/modules/learn/components/accommodation/TrackerCard"
import {
  applicationSteps,
  trackerCard,
} from "@/modules/learn/data/accommodationTracker"
import {
  applicationFixture,
  chargeFixture,
  cycleFixture,
} from "@/modules/learn/data/accommodationStates.fixtures"

/**
 * The tracker card and the five-dot rail, MOUNTED.
 *
 * Not a source scan: a component can carry every drawn string and still throw
 * on mount, and a regex over its source would go green. This proves the drawn
 * copy reaches the screen, that the four controls appear on their own gates and
 * not otherwise, and that "Pay damages" — which has no endpoint — is drawn and
 * REFUSED rather than hidden or wired to something that fakes a success.
 */

/**
 * React only treats `act()` as the real thing when the environment says so, and
 * vitest's happy-dom does not set it — the same line the staff tab suite and
 * the learn shell's refusal suite carry.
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

const buttons = (host: HTMLElement) => [...host.querySelectorAll("button")]

const button = (host: HTMLElement, label: string) =>
  buttons(host).find((candidate) => candidate.textContent === label)

const card = (over = {}, handlers = {}) =>
  render(
    <TrackerCard
      card={trackerCard(applicationFixture(over))}
      onEdit={noop}
      onRejoin={noop}
      onPayDamages={noop}
      onWithdraw={noop}
      {...handlers}
    />
  )

describe("TrackerCard", () => {
  it("draws the badge, the title, the body and both fact rows", () => {
    const host = card({
      status: "SUBMITTED",
      cycle: cycleFixture({ phase: "closed" }),
    })

    expect(host.textContent).toContain("SUBMITTED")
    expect(host.textContent).toContain(
      "Application in — allocation runs 19 Oct 2026"
    )
    expect(host.textContent).toContain(
      "Applications are closed. The allocation runs on 19 Oct 2026 — you'll get a notification either way."
    )
    expect(host.textContent).toContain("Your choices")
    expect(host.textContent).toContain(
      "1. Moremi Hall   2. Fagunwa Hall   · any hall if full"
    )
    expect(host.textContent).toContain("Priority")
    expect(host.textContent).toContain("No priority claim")
  })

  it("keeps the card when a body is withheld, and draws no empty paragraph", () => {
    const host = card({
      status: "SUBMITTED",
      cycle: cycleFixture({ phase: "open" }),
    })

    expect(host.textContent).toContain("SUBMITTED")
    expect(host.textContent).toContain("Your choices")
    expect(host.textContent).not.toContain("Nothing is decided")
    expect(host.textContent).not.toContain("Applications are closed")
  })

  it("tones the claim line by its status", () => {
    const rejected = card({
      claim: {
        type: "medical",
        status: "REJECTED",
        auto: false,
        note: null,
        document: null,
        reason: "no report was attached",
      },
    })

    expect(rejected.textContent).toContain(
      "Medical or disability — not accepted: no report was attached"
    )
    expect(rejected.innerHTML).toContain("color: var(--neg)")
  })

  it("draws the edit control on the server's own gate", () => {
    expect(
      button(
        card({ status: "SUBMITTED", isEditable: true }),
        "Change my choices"
      )
    ).toBeDefined()
    expect(
      button(
        card({ status: "SUBMITTED", isEditable: false }),
        "Change my choices"
      )
    ).toBeUndefined()
  })

  it("draws the rejoin control on the server's own gate", () => {
    expect(
      button(
        card({ status: "LAPSED", canRejoinWaitlist: true }),
        "Rejoin the waitlist"
      )
    ).toBeDefined()
    expect(
      button(
        card({ status: "LAPSED", canRejoinWaitlist: false }),
        "Rejoin the waitlist"
      )
    ).toBeUndefined()
  })

  it("draws the withdraw control on SUBMITTED and WAITLISTED only", () => {
    expect(
      button(card({ status: "SUBMITTED" }), "Withdraw application")
    ).toBeDefined()
    expect(
      button(card({ status: "WAITLISTED" }), "Withdraw application")
    ).toBeDefined()
    expect(
      button(card({ status: "DECLINED" }), "Withdraw application")
    ).toBeUndefined()
  })

  it("calls the handler the pressed control belongs to", () => {
    const onEdit = vi.fn()
    const onWithdraw = vi.fn()

    const host = card(
      { status: "SUBMITTED", isEditable: true },
      { onEdit, onWithdraw }
    )

    act(() => {
      button(host, "Change my choices")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      )
    })
    act(() => {
      button(host, "Withdraw application")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      )
    })

    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onWithdraw).toHaveBeenCalledTimes(1)
  })

  /*
   * "Pay damages" HAS NO ENDPOINT. `POST /me/offer/accept` bills the hostel fee
   * and nothing else, so the control keeps its place, keeps its label and
   * refuses the press — the treatment "Add hall" wears on the staff rail. A
   * later round that wires it to the accept path would charge the wrong thing,
   * and this assertion is what stops that passing quietly.
   */
  it("draws 'Pay damages' and refuses it, because it has no endpoint", () => {
    const onPayDamages = vi.fn()

    const host = card(
      {
        status: "CHECKED_OUT",
        charges: [
          chargeFixture({
            kind: "DAMAGES",
            status: "UNPAID",
            amountMinor: 3_700_000,
            place: "Moremi Hall A104",
          }),
        ],
      },
      { onPayDamages }
    )

    const pay = button(host, "Pay damages")

    expect(pay).toBeDefined()
    expect(pay?.disabled).toBe(true)
    expect(pay?.style.color).toBe("var(--txt4)")

    act(() => {
      pay?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(onPayDamages).not.toHaveBeenCalled()
  })

  it("draws no damages control when nothing is owed", () => {
    expect(
      button(card({ status: "CHECKED_OUT", charges: [] }), "Pay damages")
    ).toBeUndefined()
  })

  it("itemises the damages in the body", () => {
    const host = card({
      status: "CHECKED_OUT",
      charges: [
        chargeFixture({
          kind: "DAMAGES",
          status: "UNPAID",
          amountMinor: 3_700_000,
          items: ["Ceiling fan", "Door lock & key"],
        }),
      ],
    })

    expect(host.textContent).toContain(
      "Damages of ₦37,000 were billed at inspection (Ceiling fan, Door lock & key)."
    )
  })
})

describe("ApplicationSteps", () => {
  it("draws the five labels and their subs", () => {
    const host = render(
      <ApplicationSteps steps={applicationSteps(applicationFixture())} />
    )

    for (const label of [
      "Applied",
      "Allocation",
      "Offer & payment",
      "Check-in",
      "Resident",
    ]) {
      expect(host.textContent).toContain(label)
    }

    expect(host.textContent).toContain("12 Oct")
    expect(host.textContent).toContain("19 Oct 2026")
    expect(host.textContent).toContain("48h to pay")
    expect(host.textContent).toContain("26 Oct – 1 Nov 2026")
    expect(host.textContent).toContain("2026/2027")
  })

  /* The second `padding` declaration on the drawn block wins: 16px, not 20px. */
  it("sits in the card's own 16px padding, as the cascade resolves it", () => {
    const host = render(
      <ApplicationSteps steps={applicationSteps(applicationFixture())} />
    )

    const outer = host.firstElementChild as HTMLElement

    expect(outer.style.padding).toBe("16px 22px")
  })

  it("draws four rules and not five", () => {
    const host = render(
      <ApplicationSteps steps={applicationSteps(applicationFixture())} />
    )

    const rules = [...host.querySelectorAll("span")].filter(
      (span) => span.style.height === "2px"
    )

    expect(rules).toHaveLength(4)
  })

  it("keeps a step whose instant is missing and drops only its sub", () => {
    const host = render(
      <ApplicationSteps
        steps={applicationSteps(
          applicationFixture({ submittedAt: null, cycle: null })
        )}
      />
    )

    expect(host.textContent).toContain("Applied")
    expect(host.textContent).toContain("Resident")
    expect(host.textContent).not.toContain("12 Oct")
    expect(host.textContent).not.toContain("h to pay")
  })
})
