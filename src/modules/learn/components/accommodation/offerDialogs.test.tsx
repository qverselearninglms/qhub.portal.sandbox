// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DeclineOfferDialog } from "@/modules/learn/components/accommodation/DeclineOfferDialog"
import { GiveUpBedDialog } from "@/modules/learn/components/accommodation/GiveUpBedDialog"
import { WithdrawApplicationDialog } from "@/modules/learn/components/accommodation/WithdrawApplicationDialog"
import {
  giveUpBedCopy,
  type GiveUpBedCopy,
} from "@/modules/learn/data/accommodationSlip"
import { withdrawDialogSub } from "@/modules/learn/data/accommodationTracker"
import {
  applicationFixture,
  cycleFixture,
} from "@/modules/learn/data/accommodationStates.fixtures"

/**
 * The three dialogs this bucket adds, mounted — as `dialogs.test.tsx` does for
 * the four the resident state shipped.
 *
 * ALL THREE GIVE SOMETHING UP IRREVERSIBLY, which is what this suite is really
 * about: each carries the canvas's `var(--neg)` primary, each says in its sub
 * what cannot be undone, and none of them can be dismissed by the scrim. Also
 * proved: the refusal box shows the SERVER'S words rather than composed ones,
 * the primary is inert while a request is in flight, and the two subs this API
 * cannot serve are absent rather than filled in.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
})

afterEach(() => {
  host.remove()
})

function mount(element: ReactElement): void {
  const root = createRoot(host)
  act(() => {
    root.render(element)
  })
}

function button(label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find(
    (candidate) => candidate.textContent === label
  )

  if (found === undefined) throw new Error(`no button reads "${label}"`)

  return found
}

function click(label: string): void {
  const target = button(label)

  act(() => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

const dialog = () => host.querySelector("[role='dialog']")

const noop = () => undefined

describe("Decline your offer?", () => {
  const decline = (over: Record<string, unknown> = {}) => (
    <DeclineOfferDialog
      refusal={null}
      sending={false}
      onDecline={noop}
      onClose={noop}
      {...over}
    />
  )

  it("draws the drawn title, sub and primary", () => {
    mount(decline())

    expect(host.textContent).toContain("Decline your offer?")
    expect(host.textContent).toContain(
      "The bed goes to the next student on the waitlist straight away. You can't apply again this cycle."
    )
    expect(button("Decline offer")).toBeTruthy()
    expect(button("Cancel")).toBeTruthy()
  })

  it("wears the neg fill on its primary, as the canvas draws it", () => {
    mount(decline())

    expect(button("Decline offer").style.background).toBe("var(--neg)")
  })

  it("has no field in it, as drawn", () => {
    mount(decline())

    expect(host.querySelectorAll("input")).toHaveLength(0)
    expect(host.querySelectorAll("textarea")).toHaveLength(0)
  })

  it("declines on the primary and closes on Cancel", () => {
    const onDecline = vi.fn()
    const onClose = vi.fn()

    mount(decline({ onDecline, onClose }))

    click("Decline offer")
    click("Cancel")

    expect(onDecline).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("is inert while the request is in flight", () => {
    const onDecline = vi.fn()

    mount(decline({ sending: true, onDecline }))

    expect(button("Decline offer").disabled).toBe(true)

    click("Decline offer")

    expect(onDecline).not.toHaveBeenCalled()
  })

  it("reads the server's own refusal, not a composed one", () => {
    mount(decline({ refusal: "This offer has already lapsed." }))

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "This offer has already lapsed."
    )
  })

  /* The accommodation scrim is drawn with no click handler on it at all. */
  it("is not dismissed by the scrim", () => {
    const onClose = vi.fn()

    mount(decline({ onClose }))

    const scrim = host.firstElementChild as HTMLElement

    act(() => {
      scrim.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(onClose).not.toHaveBeenCalled()
  })

  /* Q114: every dismissible overlay in this app takes Escape. */
  it("closes on Escape", () => {
    const onClose = vi.fn()

    mount(decline({ onClose }))

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })

    expect(onClose).toHaveBeenCalled()
  })
})

describe("Withdraw your application?", () => {
  const withdraw = (over: Record<string, unknown> = {}) => (
    <WithdrawApplicationDialog
      sub={withdrawDialogSub("WAITLISTED", "offers")}
      refusal={null}
      sending={false}
      onWithdraw={noop}
      onClose={noop}
      {...over}
    />
  )

  it("names the waitlist place that is lost", () => {
    mount(withdraw())

    expect(host.textContent).toContain("Withdraw your application?")
    expect(host.textContent).toContain(
      "You leave the waitlist and lose your place in it."
    )
    expect(button("Withdraw").style.background).toBe("var(--neg)")
  })

  it("says re-applying is closed once the phase has moved on", () => {
    mount(withdraw({ sub: withdrawDialogSub("SUBMITTED", "closed") }))

    expect(host.textContent).toContain(
      "Applications are closed — you won't be able to apply again this cycle."
    )
  })

  /*
   * THE OPEN BRANCH'S SUB IS DRAWN FROM THE APPLICANT CYCLE'S CLOSE INSTANT.
   * This case asserted it was unservable, on the premise that the instant
   * belongs to a different cycle; where the application's phase is `open` the
   * two are the same row, because at most one cycle can be applicant-live.
   * `trackerCard`'s own test carries the full argument.
   */
  it("names the date a student may apply again while applications are open", () => {
    mount(
      withdraw({
        sub: withdrawDialogSub(
          "SUBMITTED",
          "open",
          "2026-10-17T12:00:00+01:00"
        ),
      })
    )

    expect(host.textContent).toContain("Withdraw your application?")
    expect(button("Withdraw")).toBeTruthy()
    expect(host.textContent).toContain("You can apply again until 17 Oct 2026.")
  })

  it("opens with no sub when the caller has no close instant", () => {
    // Withheld, not drawn with a hole — the dialog still opens and still acts.
    mount(withdraw({ sub: withdrawDialogSub("SUBMITTED", "open", null) }))

    expect(host.textContent).toContain("Withdraw your application?")
    expect(button("Withdraw")).toBeTruthy()
    expect(host.textContent).not.toContain("You can apply again until")
  })

  it("withdraws on the primary and is inert while sending", () => {
    const onWithdraw = vi.fn()

    mount(withdraw({ onWithdraw }))
    click("Withdraw")
    expect(onWithdraw).toHaveBeenCalledTimes(1)

    mount(withdraw({ onWithdraw, sending: true }))
    expect(button("Withdraw").disabled).toBe(true)
    click("Withdraw")
    expect(onWithdraw).toHaveBeenCalledTimes(1)
  })

  it("reads the server's own refusal", () => {
    mount(withdraw({ refusal: "Applications cannot be withdrawn in session." }))

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "Applications cannot be withdrawn in session."
    )
  })
})

describe("Give up your bed?", () => {
  const paid = (over = {}) =>
    applicationFixture({
      status: "PAID",
      paidAmountMinor: 12_000_000,
      cycle: cycleFixture({ phase: "offers", refundPercent: 100 }),
      ...over,
    })

  const giveUp = (over: Record<string, unknown> = {}) => (
    <GiveUpBedDialog
      copy={giveUpBedCopy(paid())}
      refusal={null}
      sending={false}
      onGiveUp={noop}
      onClose={noop}
      {...over}
    />
  )

  it("quotes one figure in the sub and in the primary's own label", () => {
    mount(giveUp())

    expect(host.textContent).toContain("Give up your bed?")
    expect(host.textContent).toContain(
      "You get ₦120,000 back (100%) through the bursary. The bed goes to the next student on the waitlist. This can't be undone."
    )
    expect(button("Give up bed · refund ₦120,000").style.background).toBe(
      "var(--neg)"
    )
  })

  it("halves the figure in both places once check-in has opened", () => {
    mount(
      giveUp({
        copy: giveUpBedCopy(
          paid({ cycle: cycleFixture({ phase: "checkin", refundPercent: 50 }) })
        ),
      })
    )

    expect(host.textContent).toContain("You get ₦60,000 back (50%)")
    expect(button("Give up bed · refund ₦60,000")).toBeTruthy()
  })

  it("gives up on the primary and is inert while sending", () => {
    const onGiveUp = vi.fn()

    mount(giveUp({ onGiveUp }))
    click("Give up bed · refund ₦120,000")
    expect(onGiveUp).toHaveBeenCalledTimes(1)

    mount(giveUp({ onGiveUp, sending: true }))
    expect(button("Give up bed · refund ₦120,000").disabled).toBe(true)
    click("Give up bed · refund ₦120,000")
    expect(onGiveUp).toHaveBeenCalledTimes(1)
  })

  it("reads the server's own refusal", () => {
    mount(giveUp({ refusal: "This bed has already been released." }))

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "This bed has already been released."
    )
  })

  /*
   * NO FIGURE, NO DIALOG. A confirm whose whole content is "you get {blank}
   * back" is the hole this lift is forbidden to draw. Unreachable in the PAID
   * state — the amount is written at payment — so it is a defensive branch, and
   * it withholds rather than guesses.
   */
  it("draws nothing at all when there is no refund figure to quote", () => {
    const empty: GiveUpBedCopy = giveUpBedCopy(paid({ paidAmountMinor: null }))

    mount(giveUp({ copy: empty }))

    expect(dialog()).toBeNull()
    expect(host.textContent).toBe("")
  })
})
