// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE PAYMENT-API CARD AND THE COULDN'T-MATCH CARD — `Fee Collection.dc.html`
 * `:71-101`, the second and third of that screen's five.
 *
 * What this suite is answerable for is what an operator can be hurt by: that
 * the key is never shown, that the unit's consequence is stated before the
 * choice is made, that the card is not drawn for a school with no API to
 * read, that a reader with no grant can write nothing, and that no control is
 * offered for a verb this console cannot call.
 *
 * Mounted for real, as the mode card's suite is and for its reason: a
 * component can hold the right string and still throw on mount.
 * `createElement`, so there is no JSX in here.
 */
const mocks = vi.hoisted(() => ({
  collection: vi.fn(),
  saveApi: vi.fn(),
  saveKey: vi.fn(),
  can: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("@/modules/platform-fee-collection/hooks/use-fee-collection", () => ({
  useFeeCollection: () => mocks.collection(),
}))

vi.mock(
  "@/modules/platform-fee-collection/hooks/use-fee-collection-mutations",
  () => ({
    useSaveFeeCollectionApi: () => ({
      mutate: mocks.saveApi,
      isPending: false,
    }),
    useStoreFeeCollectionApiKey: () => ({
      mutate: mocks.saveKey,
      isPending: false,
    }),
  })
)

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({ can: mocks.can, permissions: [] }),
}))

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: vi.fn() },
}))

import { CouldNotMatchCard } from "./CouldNotMatchCard"
import { PaymentApiCard } from "./PaymentApiCard"

/** The shape `SchoolApiConnection::card()` answers. */
const api = (over: Record<string, unknown> = {}) => ({
  mode: "api",
  schoolCollects: true,
  endpoint: "https://portal.kasu.edu.ng/api/payments",
  keySet: true,
  unit: "kobo",
  units: ["kobo", "naira"],
  schedule: "hourly",
  scheduleLabel: "Every hour",
  schedules: [
    { value: "quarter_hourly", label: "Every 15 minutes" },
    { value: "hourly", label: "Every hour" },
    { value: "daily_6am", label: "Once a day, 6am" },
  ],
  fieldMap: {
    matric_no: "matricNumber",
    fee_code: "feeCode",
    amount_minor: "amountKobo",
    reference: "ref",
    paid_at: "paidOn",
  },
  fieldDefaults: {
    matric_no: "matric_no",
    fee_code: "fee_code",
    amount_minor: "amount_minor",
    reference: "reference",
    paid_at: "paid_at",
  },
  status: "connected",
  testedAt: "2026-11-04T09:00:00+01:00",
  lastSyncAt: null,
  hasCursor: false,
  runs: [],
  blockedBy: null,
  refused: [],
  ...over,
})

const refused = (over: Record<string, unknown> = {}) => ({
  id: 41,
  runId: 7,
  where: "line",
  line: 2,
  matricNumber: "KASU/2026/10234",
  fee: "TUI",
  amount: "60000.00",
  amountMinor: 6_000_000,
  amountNaira: "₦60,000.00",
  reference: "BURSARY-1",
  outcome: "NO_INVOICE",
  reasons: null,
  why: "No unpaid invoice for that fee.",
  ...over,
})

const read = (over: Record<string, unknown> = {}) => ({
  data: { mode: "api", api: api(over) },
})

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  mocks.can.mockReturnValue(true)
  mocks.saveApi.mockReset()
  mocks.saveKey.mockReset()
  mocks.collection.mockReturnValue(read())
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = () => {
  act(() => {
    root.render(createElement(PaymentApiCard, { tenantId: 7, short: "KASU" }))
  })
}

const mountRefusals = () => {
  act(() => {
    root.render(createElement(CouldNotMatchCard, { tenantId: 7 }))
  })
}

const labelled = (label: string): HTMLInputElement | null =>
  host.querySelector(`[aria-label="${label}"]`)

const buttonSaying = (text: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find(
    (each) => each.textContent?.trim() === text
  )

/** Through the prototype's own setter, or React treats the input as a no-op. */
const type = (label: string, value: string) => {
  const input = labelled(label)

  expect(input, label).not.toBeNull()

  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set

    setter?.call(input, value)
    input?.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

/**
 * Leave a field.
 *
 * `focusout` AND NOT `blur`. React maps `onBlur` onto the native focusOUT
 * event, because `blur` does not bubble and React's listener sits at the root
 * — so a dispatched `blur` reaches nothing and the commit never runs. Three
 * cases in this file failed on exactly that, all of them reading "expected
 * vi.fn() to be called", which is indistinguishable from the component not
 * committing at all.
 */
const blur = (label: string) => {
  act(() => {
    labelled(label)?.dispatchEvent(
      new FocusEvent("focusout", { bubbles: true })
    )
  })
}

describe("whether the card is drawn at all, :174", () => {
  it("draws the connection for a school whose own system reports payments", () => {
    mount()

    expect(host.textContent).toContain("KASU's payment API")
  })

  /*
   * NOT IN THE OTHER TWO MODES — `apiOn = isApi`. A school whose fees Qverse
   * collects has no API to read, and one that uploads a list reports through
   * the list; the server says the first of those in words ("Qverse collects
   * this school's fees, so there is no payments API to read."). Drawing a
   * configuration surface for a connection that school will never have is
   * worse than the sentence explaining itself.
   */
  it("draws nothing for a school that has no API to read", () => {
    for (const mode of ["qverse", "manual"]) {
      mocks.collection.mockReturnValue({
        data: { mode, api: api({ mode }) },
      })
      mount()

      expect(host.textContent, mode).not.toContain("payment API")
    }
  })

  it("draws nothing while the read is still out", () => {
    mocks.collection.mockReturnValue({ data: undefined })
    mount()

    expect(host.textContent).toBe("")
  })
})

describe("the status pill and the last sync, :73", () => {
  it("says a connection is connected", () => {
    mount()

    expect(host.textContent).toContain("CONNECTED")
  })

  /*
   * AND A FRESH CONNECTION IS NOT FAILING. `untested` is its own state, and
   * drawing it in neg would have an operator chasing a fault that has not
   * happened.
   */
  it("tells an untested connection apart from a failing one", () => {
    mocks.collection.mockReturnValue(read({ status: "untested" }))
    mount()

    expect(host.textContent).toContain("NOT TESTED")
    expect(host.textContent).not.toContain("FAILING")
  })

  it("says never when nothing has synced", () => {
    mount()

    expect(host.textContent).toContain("Last sync never")
  })
})

describe("the key, which is never shown, :77", () => {
  /*
   * WHETHER, NEVER WHAT — B152 §2. There is no route that returns the value,
   * so the field starts EMPTY and the placeholder carries the fact.
   */
  it("starts empty and says only that a key is stored", () => {
    mount()

    const field = labelled("API key")

    expect(field?.value).toBe("")
    expect(field?.getAttribute("placeholder")).toBe(
      "Set · stored encrypted · never shown"
    )
    expect(field?.getAttribute("type")).toBe("password")
  })

  it("asks for the school's own key when there is none", () => {
    mocks.collection.mockReturnValue(read({ keySet: false }))
    mount()

    expect(labelled("API key")?.getAttribute("placeholder")).toBe(
      "Paste the key KASU gave you"
    )
  })

  /*
   * SAVE APPEARS ONLY ONCE SOMETHING IS TYPED — `apiKeySaveOn`, `:190`. A
   * standing button over an empty field would offer to save nothing, and the
   * route reads an empty string as CLEAR THE KEY.
   */
  it("offers no save until something is typed", () => {
    mount()

    expect(buttonSaying("Save key")).toBeUndefined()

    type("API key", "sk-live-abc")

    expect(buttonSaying("Save key")).toBeTruthy()
  })

  it("sends the typed key on its own route", () => {
    mount()
    type("API key", "  sk-live-abc  ")

    act(() => {
      buttonSaying("Save key")?.click()
    })

    expect(mocks.saveKey).toHaveBeenCalledTimes(1)
    expect(mocks.saveKey.mock.calls[0][0]).toBe("sk-live-abc")

    /* And NOT through the other route, which would drop it silently. */
    expect(mocks.saveApi).not.toHaveBeenCalled()
  })
})

describe("the endpoint, :76", () => {
  /*
   * WRITES ON BLUR, NOT PER KEYSTROKE. The server validates `url` and
   * `starts_with:https://`, so a PUT per keystroke refuses an operator eight
   * times while they type "https://".
   */
  it("holds what is typed until the field is left", () => {
    mount()
    type("Endpoint (HTTPS, returns paid students as JSON)", "https://a.ng/pay")

    expect(mocks.saveApi).not.toHaveBeenCalled()

    blur("Endpoint (HTTPS, returns paid students as JSON)")

    expect(mocks.saveApi).toHaveBeenCalledWith({ endpoint: "https://a.ng/pay" })
  })

  /*
   * AND SENDS NOTHING WHEN NOTHING CHANGED. Leaving a field untouched is not
   * a write, and a resend would stamp a change nobody made.
   */
  it("sends nothing when the value is the stored one", () => {
    mount()
    blur("Endpoint (HTTPS, returns paid students as JSON)")

    expect(mocks.saveApi).not.toHaveBeenCalled()
  })

  /* An emptied field is `null`, which is how the column is cleared. */
  it("clears the endpoint rather than storing an empty string", () => {
    mount()
    type("Endpoint (HTTPS, returns paid students as JSON)", "   ")
    blur("Endpoint (HTTPS, returns paid students as JSON)")

    expect(mocks.saveApi).toHaveBeenCalledWith({ endpoint: null })
  })
})

describe("the unit, and what it costs to get wrong, :83-85", () => {
  /*
   * THE CONSEQUENCE IS STATED BEFORE THE CHOICE IS MADE. `api_unit` is
   * nullable with no default, deliberately, because "a wrong unit multiplies
   * or divides every payment by 100" — and that is the sentence an unset
   * connection shows.
   */
  it("says the unit is required, and what getting it wrong does", () => {
    mocks.collection.mockReturnValue(read({ unit: null }))
    mount()

    expect(host.textContent).toContain("Required. There's no default")
    expect(host.textContent).toContain(
      "multiplies or divides every payment by 100"
    )
  })

  it("reads an example in the chosen unit", () => {
    mount()

    expect(host.textContent).toContain("150000 is read as ₦1,500.00.")

    mocks.collection.mockReturnValue(read({ unit: "naira" }))
    mount()

    expect(host.textContent).toContain("1500.00 is read as ₦1,500.00.")
  })

  it("writes the unit at once, because a chip is a finished choice", () => {
    mount()

    act(() => {
      buttonSaying("Naira")?.click()
    })

    expect(mocks.saveApi).toHaveBeenCalledWith({ unit: "naira" })
  })
})

describe("the schedule, :79-80", () => {
  it("offers the server's own options, with its labels", () => {
    mount()

    for (const label of ["Every 15 minutes", "Every hour", "Once a day, 6am"]) {
      expect(buttonSaying(label), label).toBeTruthy()
    }
  })

  it("marks the chosen one, and only that one", () => {
    mount()

    expect(buttonSaying("Every hour")?.getAttribute("aria-checked")).toBe(
      "true"
    )
    expect(buttonSaying("Every 15 minutes")?.getAttribute("aria-checked")).toBe(
      "false"
    )
  })

  it("writes a pressed schedule at once", () => {
    mount()

    act(() => {
      buttonSaying("Once a day, 6am")?.click()
    })

    expect(mocks.saveApi).toHaveBeenCalledWith({ schedule: "daily_6am" })
  })
})

describe("the field map's five rows, :86-87", () => {
  it("draws a row per field, with the school's own name in it", () => {
    mount()

    for (const [label, theirs] of [
      ["Matric number", "matricNumber"],
      ["Fee code", "feeCode"],
      ["Amount", "amountKobo"],
      ["Reference", "ref"],
      ["Paid on", "paidOn"],
    ]) {
      expect(labelled(label)?.value, label).toBe(theirs)
    }
  })

  /*
   * ONE KEY PER WRITE, KEYED THE SERVER'S WAY. The canvas names these fields
   * `matric / fee / amount / ref / paidAt`; `SchoolApiFields` names them
   * `matric_no / fee_code / amount_minor / reference / paid_at`, and a body
   * keyed the canvas's way is a body the server drops.
   */
  it("sends the changed row under the server's own key", () => {
    mount()
    type("Amount", " amount_in_kobo ")
    blur("Amount")

    expect(mocks.saveApi).toHaveBeenCalledWith({
      fieldMap: { amount_minor: "amount_in_kobo" },
    })
  })

  /*
   * AND AN EMPTIED ROW IS NOT SENT. `SchoolApiFields::map()` falls back to
   * the defaults for an absent key, so clearing a row would have to mean
   * "use the default" — and the PUT has no way to say that. Sending "" would
   * store a field name that matches nothing in the school's payload, and
   * every row would then be unreadable.
   */
  it("refuses to send an emptied mapping", () => {
    mount()
    type("Reference", "   ")
    blur("Reference")

    expect(mocks.saveApi).not.toHaveBeenCalled()
  })
})

describe("what is still missing, :78", () => {
  /*
   * SHOWN STANDING, where the canvas shows it on a press. `apiErr` is filled
   * by Test connection and Sync now, and neither is on this screen, so the
   * slot would never show anything. The server composes the same sentences
   * continuously, and each names exactly what is left to do.
   */
  it("says what is stopping the connection", () => {
    mocks.collection.mockReturnValue(
      read({ blockedBy: "Save the API key first." })
    )
    mount()

    expect(host.textContent).toContain("Save the API key first.")
  })

  it("says nothing when nothing is missing", () => {
    mount()

    expect(host.textContent).not.toContain("Save the API key first.")
  })
})

describe("a reader with no grant", () => {
  /*
   * EVERY FIELD AND CHIP INERT — the canvas's `roSet`, which is `!canSet`.
   * The read is `infrastructure.read` and the write `infrastructure.manage`,
   * so an operator who can open this card may not be able to write it.
   */
  it("can read the connection and change nothing", () => {
    mocks.can.mockReturnValue(false)
    mount()

    expect(host.textContent).toContain("KASU's payment API")

    expect(
      labelled("Endpoint (HTTPS, returns paid students as JSON)")?.disabled
    ).toBe(true)
    expect(labelled("API key")?.disabled).toBe(true)
    expect(labelled("Matric number")?.disabled).toBe(true)
    expect(buttonSaying("Every hour")?.disabled).toBe(true)
    expect(buttonSaying("Naira")?.disabled).toBe(true)
  })
})

describe("the three controls this console has no route for", () => {
  /*
   * NOT DRAWN, AND THE ROUTE TABLE IS WHY. `Test connection`, `Sync now` and
   * `Dismiss` exist only on the school's own host. A press that 404s is worse
   * than an absent control, and the same judgement was made on the Websites
   * pane's editable custom-domain field.
   *
   * ASSERTED BY NAME rather than by counting buttons: a count would pass the
   * day one of them was added back under another label.
   */
  it("offers no press it cannot make", () => {
    mocks.collection.mockReturnValue(read({ refused: [refused()] }))
    mount()

    for (const label of ["Test connection", "Sync now", "Testing…"]) {
      expect(buttonSaying(label), label).toBeUndefined()
    }

    mountRefusals()

    expect(buttonSaying("Dismiss")).toBeUndefined()
  })
})

describe("the couldn't-match card, :96-101", () => {
  it("counts the rows and keeps the drawn sentence", () => {
    mocks.collection.mockReturnValue(read({ refused: [refused()] }))
    mountRefusals()

    expect(host.textContent).toContain("Couldn't match · 1")
    expect(host.textContent).toContain(
      "These invoices stay unpaid until fixed at source and sent again."
    )
  })

  it("names the line, the student, the fee, the money and the reason", () => {
    mocks.collection.mockReturnValue(read({ refused: [refused()] }))
    mountRefusals()

    expect(host.textContent).toContain("Line 2")
    expect(host.textContent).toContain("KASU/2026/10234")
    expect(host.textContent).toContain("TUI")
    expect(host.textContent).toContain("₦60,000.00")
    expect(host.textContent).toContain("No unpaid invoice for that fee.")
  })

  /*
   * A PULLED ROW HAS NO LINE TO NAME, and says so. A client inferring this
   * from the number would send a bursary to line 0 of their own spreadsheet.
   */
  it("says a pulled row came from the API", () => {
    mocks.collection.mockReturnValue(
      read({ refused: [refused({ where: "api", line: 0 })] })
    )
    mountRefusals()

    expect(host.textContent).toContain("From the API")
    expect(host.textContent).not.toContain("Line 0")
  })

  /*
   * AND NOTHING IS DRAWN WHEN NOTHING IS REFUSED — `unOn`, `:203`. An empty
   * card headed "Couldn't match · 0" is a standing invitation to read a list
   * that is not there.
   */
  it("draws nothing when every row matched", () => {
    mountRefusals()

    expect(host.textContent).toBe("")
  })
})
