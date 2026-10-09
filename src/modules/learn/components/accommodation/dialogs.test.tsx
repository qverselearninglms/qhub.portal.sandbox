// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CheckOutEarlyDialog } from "@/modules/learn/components/accommodation/CheckOutEarlyDialog"
import { PayDialog } from "@/modules/learn/components/accommodation/PayDialog"
import { ReportRepairDialog } from "@/modules/learn/components/accommodation/ReportRepairDialog"
import { RoomChangeDialog } from "@/modules/learn/components/accommodation/RoomChangeDialog"

/**
 * The student accommodation dialogs, mounted.
 *
 * Three things only a mount proves. That the drawn copy reaches the screen.
 * That the primary is genuinely inert until the API's own floor is met — a
 * drawn dim button that still submits is a 422 the student cannot read. And
 * that the shell closes the way the drawing says it does: the scrim is inert,
 * the ✕ and Cancel close, and Escape closes, which is the one place this lift
 * departs from a literal reading of "Cancel / ✕ only" and does so under a
 * repo-wide ruling (Q114).
 */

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
    (b) => b.textContent === label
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

/**
 * Types into a controlled field the way a person does.
 *
 * Assigning `.value` directly does not reach React: its onChange rides the
 * native value SETTER, and a plain assignment skips the descriptor React
 * patched. So the prototype's own setter is called, and then the input event is
 * dispatched — which is what React listens for.
 */
function type(element: Element, value: string): void {
  const field = element as HTMLInputElement | HTMLTextAreaElement

  const setter = Object.getOwnPropertyDescriptor(
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype,
    "value"
  )?.set

  act(() => {
    if (setter === undefined) field.value = value
    else setter.call(field, value)

    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const field = (placeholder: string): Element => {
  const found = host.querySelector(`[placeholder="${placeholder}"]`)

  if (found === null) throw new Error(`no field reads "${placeholder}"`)

  return found
}

describe("Report a repair", () => {
  const dialog = (over: Record<string, unknown> = {}) => (
    <ReportRepairDialog
      bedLabel="Moremi Hall · Room A104 · Bed B"
      refusal={null}
      sending={false}
      onSend={() => undefined}
      onClose={() => undefined}
      {...over}
    />
  )

  it("draws the drawn title, the bed, both chip sets and the entry toggle", () => {
    mount(dialog())

    expect(host.textContent).toContain("Report a repair")
    expect(host.textContent).toContain("Moremi Hall · Room A104 · Bed B")
    expect(host.textContent).toContain("What needs fixing")
    expect(host.textContent).toContain("Plumbing")
    expect(host.textContent).toContain("Pest control")
    expect(host.textContent).toContain("How urgent")
    expect(host.textContent).toContain("Normal · within 3 days")
    expect(host.textContent).toContain("Urgent · safety or water · within 24h")
    expect(host.textContent).toContain("Staff may enter while I'm out")
    expect(field("Describe it — where in the room, since when")).toBeTruthy()
    expect(host.textContent).toContain("Send to the hall office")
  })

  it("opens with staff-may-enter on, as the canvas opens it", () => {
    mount(dialog())

    const toggle = host.querySelector("[role='switch']")

    expect(toggle?.getAttribute("aria-checked")).toBe("true")
  })

  it("will not send without a category and ten characters", () => {
    const onSend = vi.fn()
    mount(dialog({ onSend }))

    expect(button("Send to the hall office").disabled).toBe(true)

    type(field("Describe it — where in the room, since when"), "The tap leaks")
    expect(button("Send to the hall office").disabled).toBe(true)

    click("Plumbing")
    expect(button("Send to the hall office").disabled).toBe(false)

    click("Send to the hall office")
    expect(onSend).toHaveBeenCalledWith({
      category: "Plumbing",
      urgency: "NORMAL",
      description: "The tap leaks",
      mayEnter: true,
    })
  })

  it("shows the API's own refusal and keeps what was typed", () => {
    mount(
      dialog({
        refusal: "You are not a resident of any hall in this cycle.",
      })
    )

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "You are not a resident of any hall in this cycle."
    )
    expect(host.textContent).toContain("Report a repair")
  })
})

describe("Ask for a room change", () => {
  const dialog = (over: Record<string, unknown> = {}) => (
    <RoomChangeDialog
      refusal={null}
      sending={false}
      onSend={() => undefined}
      onClose={() => undefined}
      {...over}
    />
  )

  it("draws the drawn title, sub, field and the one hall chip there is a source for", () => {
    mount(dialog())

    expect(host.textContent).toContain("Ask for a room change")
    expect(host.textContent).toContain(
      "The hall office approves it when a bed is free, or tells you why not."
    )
    expect(field("Why you need to move")).toBeTruthy()
    expect(host.textContent).toContain("Where to")
    expect(host.textContent).toContain("Same hall")
    expect(host.textContent).toContain("Send request")
  })

  it("sends a null hall, which is what same-hall means to the service", () => {
    const onSend = vi.fn()
    mount(dialog({ onSend }))

    expect(button("Send request").disabled).toBe(true)

    type(field("Why you need to move"), "My roommate plays music all night")
    click("Send request")

    expect(onSend).toHaveBeenCalledWith({
      reason: "My roommate plays music all night",
      preferredHallId: null,
    })
  })
})

describe("Check out early", () => {
  const dialog = (over: Record<string, unknown> = {}) => (
    <CheckOutEarlyDialog
      refusal={null}
      sending={false}
      onSend={() => undefined}
      onClose={() => undefined}
      {...over}
    />
  )

  it("draws the drawn title, sub and both fields", () => {
    mount(dialog())

    expect(host.textContent).toContain("Check out early")
    expect(host.textContent).toContain(
      "The hall office inspects the room with you before you hand back the key. There's no refund after check-in."
    )
    expect(field("Date you're leaving — e.g. 30 Nov 2026")).toBeTruthy()
    expect(field("Reason")).toBeTruthy()
    expect(host.textContent).toContain("Request check-out")
  })

  it("needs both a day and a reason", () => {
    const onSend = vi.fn()
    mount(dialog({ onSend }))

    type(field("Reason"), "Graduating")
    expect(button("Request check-out").disabled).toBe(true)

    type(field("Date you're leaving — e.g. 30 Nov 2026"), "30 Nov 2026")
    expect(button("Request check-out").disabled).toBe(false)

    click("Request check-out")
    expect(onSend).toHaveBeenCalledWith({
      reason: "Graduating",
      leavingOn: "30 Nov 2026",
    })
  })
})

describe("the shell's close path", () => {
  it("closes on the ✕ and on Cancel", () => {
    const onClose = vi.fn()
    mount(
      <RoomChangeDialog
        refusal={null}
        sending={false}
        onSend={() => undefined}
        onClose={onClose}
      />
    )

    click("✕")
    click("Cancel")

    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it("does NOT close on the scrim — the drawn scrim carries no handler", () => {
    const onClose = vi.fn()
    mount(
      <RoomChangeDialog
        refusal={null}
        sending={false}
        onSend={() => undefined}
        onClose={onClose}
      />
    )

    const scrim = host.firstElementChild

    if (scrim === null) throw new Error("the dialog draws a scrim")

    act(() => {
      scrim.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(onClose).not.toHaveBeenCalled()
  })

  it("closes on Escape, per Q114", () => {
    const onClose = vi.fn()
    mount(
      <RoomChangeDialog
        refusal={null}
        sending={false}
        onSend={() => undefined}
        onClose={onClose}
      />
    )

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    })

    expect(onClose).toHaveBeenCalledOnce()
  })

  it("announces itself as a dialog with a name", () => {
    mount(
      <RoomChangeDialog
        refusal={null}
        sending={false}
        onSend={() => undefined}
        onClose={() => undefined}
      />
    )

    const panel = host.querySelector("[role='dialog']")

    expect(panel?.getAttribute("aria-label")).toBe("Ask for a room change")
  })
})

describe("the pay dialog", () => {
  const dialog = (over: Record<string, unknown> = {}) => (
    <PayDialog
      variant="accommodation"
      phase="choose"
      amount="₦180,000"
      what="Hostel fee · Moremi Hall A104"
      reference=""
      refusal={null}
      onPay={() => undefined}
      onClose={() => undefined}
      {...over}
    />
  )

  it("names the figure and what it is for, and offers the three drawn methods", () => {
    mount(dialog())

    expect(host.textContent).toContain("Pay ₦180,000")
    expect(host.textContent).toContain("Hostel fee · Moremi Hall A104")
    expect(host.textContent).toContain("Card")
    expect(host.textContent).toContain("Bank transfer")
    expect(host.textContent).toContain("USSD")
    expect(host.textContent).toContain(
      "Visa, Mastercard or Verve — through the school's payment gateway"
    )
    expect(host.textContent).toContain("Pay now")
  })

  it("draws no canvas-only simulation toggle", () => {
    mount(dialog())

    expect(host.textContent).not.toContain("canvas-only")
  })

  it("withholds the test-mode banner, which has no source in this repo", () => {
    mount(dialog())

    expect(host.textContent).not.toContain("Test mode")
  })

  it("changes the note with the method", () => {
    mount(dialog())

    click("Bank transfer")

    expect(host.textContent).toContain(
      "A one-time account number, valid for 30 minutes"
    )
  })

  it("sends the method the API takes", () => {
    const onPay = vi.fn()
    mount(dialog({ onPay }))

    click("USSD")
    click("Pay now")

    expect(onPay).toHaveBeenCalledWith("USSD")
  })

  it("keeps the deadline clause on this dialog's declined box", () => {
    mount(dialog({ phase: "failed" }))

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "Your bank declined the payment — nothing was taken. Try again or use another method; the offer deadline hasn't changed."
    )
  })

  it("drops it on the Payments page's", () => {
    mount(dialog({ variant: "invoice", phase: "failed" }))

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "Your bank declined the payment — nothing was taken. Try again or use another method."
    )
  })

  it("renders the server's paused sentence and one way out", () => {
    mount(
      dialog({
        phase: "paused",
        refusal:
          "Payments are paused — the school's payment setup isn't complete. Nothing was charged; try again later.",
      })
    )

    expect(host.querySelector("[role='alert']")?.textContent).toBe(
      "Payments are paused — the school's payment setup isn't complete. Nothing was charged; try again later."
    )
    expect(button("OK")).toBeTruthy()
    expect(host.textContent).not.toContain("Pay now")
  })

  it("waits on the bank in the drawn words", () => {
    mount(dialog({ phase: "busy" }))

    expect(host.textContent).toContain("Waiting for your bank…")
    expect(host.textContent).not.toContain("Pay now")
  })

  it("points each receipt at where that receipt lives", () => {
    mount(dialog({ phase: "done", reference: "HST-1041" }))

    expect(host.textContent).toContain("Payment received")
    expect(host.textContent).toContain(
      "Receipt HST-1041 — it's in your notifications and on your allocation slip."
    )
    expect(button("Done")).toBeTruthy()
  })

  it("draws the Payments page's held phase", () => {
    mount(dialog({ variant: "invoice", phase: "held" }))

    expect(host.textContent).toContain(
      "The amount your bank sent doesn't match the fee, so the bursary is reviewing it. You'll be told whether it's accepted or refunded — don't pay again."
    )
    expect(button("OK")).toBeTruthy()
  })
})
