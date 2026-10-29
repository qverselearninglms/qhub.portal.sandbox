// @vitest-environment happy-dom
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE FEE-COLLECTION CARD — `Fee Collection.dc.html:28-49`, in the console.
 *
 * What this suite is answerable for is what an operator can be hurt by: the
 * mode sentence they read before deciding whose money this is, the refusal
 * that stops them leaving a school with no way to be paid, the figure the
 * school is invoiced against, and that a reader with no grant can change
 * nothing. The wire shape itself is the API's, and the hooks are mocked.
 *
 * Mounted for real rather than matched against its own source: a component can
 * hold the right string and still throw on mount, and a regex over the file
 * would go green either way. `createElement`, so there is no JSX in here.
 */
const mocks = vi.hoisted(() => ({
  collection: vi.fn(),
  save: vi.fn(),
  can: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("@/modules/platform-fee-collection/hooks/use-fee-collection", () => ({
  useFeeCollection: () => mocks.collection(),
}))

vi.mock(
  "@/modules/platform-fee-collection/hooks/use-fee-collection-mutations",
  () => ({
    useSaveFeeCollection: () => ({ mutate: mocks.save, isPending: false }),
  })
)

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({ can: mocks.can, permissions: [] }),
}))

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: vi.fn() },
}))

import { FeeCollectionPanel } from "./FeeCollectionPanel"

/** The shape `PlatformTenantFeeCollectionController::asJson()` answers. */
const collection = (over: Record<string, unknown> = {}) => ({
  mode: "manual",
  modes: ["qverse", "manual", "api"],
  schoolCollects: true,
  accessVia: "invoice",
  accessWays: ["invoice", "online"],
  // Kobo. ₦7,500 — the column's own default.
  accessRateMinor: 750000,
  bank: {
    name: "Zenith Bank",
    accountNumber: "1012345678",
    accountName: "KASU Bursary Account",
  },
  waysToPay: ["transfer", "cash", "pos"],
  allWaysToPay: ["transfer", "cash", "pos"],
  setAt: null,
  setBy: null,
  // Kobo. ₦1,000,000 — the bound `accessRateMinor`'s own rule enforces,
  // echoed so the refusal can quote the server's figure (B139 §6a item 3).
  accessRateCeilingMinor: 100000000,
  ...over,
})

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function mount(over: Record<string, unknown> = {}) {
  mocks.collection.mockReturnValue({
    data: collection(over),
    isPending: false,
    isError: false,
    error: null,
  })

  await act(async () => {
    root.render(
      createElement(FeeCollectionPanel, { tenantId: 11, short: "KASU" })
    )
  })
}

const text = () => host.textContent ?? ""

const field = (name: string) =>
  host.querySelector<HTMLInputElement>(`#fee-collection-${name}`)

const buttonsNamed = (name: string) =>
  Array.from(host.querySelectorAll("button")).filter((button) =>
    (button.textContent ?? "").includes(name)
  )

/** Typed, then left — the cadence the card commits on. */
const typeAndLeave = async (input: HTMLInputElement, value: string) => {
  await act(async () => {
    input.value = value
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  })
}

/**
 * The same, with the keystroke React would have seen.
 *
 * `typeAndLeave` sets `.value` and blurs, which is enough for every commit on
 * this screen — they all read the typed string off the event rather than off
 * the draft. It is NOT enough to observe what the FIELD holds afterwards: with
 * no `input` event the controlled value never reaches `rateDraft`, so a
 * re-render puts the stored figure back and a test would read a revert the
 * browser never performs.
 *
 * B139 §6a item 3 says the refused figure stays in the field, so the one case
 * that asserts it has to type the way a person does.
 */
const keyInAndLeave = async (input: HTMLInputElement, value: string) => {
  /*
   * THROUGH THE PROTOTYPE'S SETTER, because React tracks the last value it
   * wrote on the node itself. Assigning `input.value` updates that tracker as
   * well, so React compares the new value with itself, decides nothing
   * changed and never calls onChange — which is why the plain assignment above
   * leaves `rateDraft` null.
   */
  const setValue = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set

  await act(async () => {
    setValue?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })

  await act(async () => {
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  })
}

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  mocks.can.mockReturnValue(true)
  mocks.save.mockReset()
  mocks.toastError.mockReset()
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

describe("who collects the fees", () => {
  it("names the school in the header and draws the drawn pill", async () => {
    await mount()

    expect(text()).toContain("Who collects KASU's fees")
    expect(text()).toContain("SCHOOL COLLECTS · MANUAL")
  })

  /*
   * THE CANVAS'S ORDER AND WORDS, with §6a's suffix on the third.
   *
   * B139 §6a item 1 keeps the API chip drawn and adds "· coming soon" to it,
   * because the puller that would read a school's own system does not exist
   * yet. The suffix is composed onto `MODE_LABELS.api` rather than retyped, so
   * the canvas's half of the label stays the canvas's.
   */
  it("offers the three modes in the canvas's order and words", async () => {
    await mount()

    expect(
      Array.from(host.querySelectorAll('[role="radio"]'))
        .map((chip) => chip.textContent)
        .slice(0, 3)
    ).toEqual([
      "Qverse collects online",
      "School collects · uploads a paid list",
      "School collects · payment API · coming soon",
    ])
  })

  it("switches the mode on a press, sending only that key", async () => {
    await mount()

    await act(async () => {
      buttonsNamed("School collects · uploads a paid list")[0]?.click()
    })

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({ mode: "manual" })
  })

  /**
   * §6a item 1 · THE API MODE CANNOT BE CHOSEN YET.
   *
   * "Pressing it changes nothing and toasts." Nothing is what matters: the
   * mode decides whether anything marks a student's fee paid at all, and
   * choosing one whose reader does not exist would stop every gate clearing.
   *
   * NOT DISABLED, which §6a says in as many words — "the API card isn't drawn
   * disabled" — and a disabled button could not raise the toast that explains
   * itself.
   */
  it("refuses the payment-API mode with a toast and writes nothing", async () => {
    await mount()

    await act(async () => {
      buttonsNamed("School collects · payment API · coming soon")[0]?.click()
    })

    expect(mocks.save).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith(
      "The payment API option opens when Qverse can read a school's system. Use the paid list until then."
    )
  })

  /**
   * AND A SCHOOL ALREADY ON IT KEEPS IT.
   *
   * §6a: "A school already set to `api` keeps it and shows the card,
   * read-only." So the suffix is keyed on what the chip WOULD set, not on the
   * stored mode — the chip for the mode a school is already in stays plain and
   * selected, and nothing here can take it away from them.
   */
  it("leaves the chip alone for a school already on the payment API", async () => {
    await mount({ mode: "api" })

    const api = Array.from(host.querySelectorAll('[role="radio"]')).filter(
      (chip) => chip.textContent?.startsWith("School collects · payment API")
    )

    expect(api.map((chip) => chip.textContent)).toEqual([
      "School collects · payment API",
    ])
    expect(api[0]?.getAttribute("aria-checked")).toBe("true")
  })

  /**
   * THE QVERSE MODE DRAWS NOTHING BELOW THE SENTENCE (:32).
   *
   * A school on `qverse` has no bursary account to name — the columns are
   * nullable precisely so provisioning does not have to invent one — so a bank
   * form here would be a form with nothing behind it and an error under it.
   */
  it("draws no bursary form while Qverse holds the money", async () => {
    await mount({ mode: "qverse", schoolCollects: false })

    expect(text()).toContain(
      "Qverse collects every fee online through the gateway and remits KASU's share monthly in Settlements."
    )
    expect(text()).not.toContain("Students pay into")
    expect(text()).not.toContain("Ways to pay")
    expect(text()).not.toContain("Gates still apply")
  })
})

describe("the bursary account", () => {
  it("draws the three stored fields", async () => {
    await mount()

    expect(text()).toContain("Students pay into")
    expect(field("bankName")?.value).toBe("Zenith Bank")
    expect(field("bankAccountNumber")?.value).toBe("1012345678")
    expect(field("bankAccountName")?.value).toBe("KASU Bursary Account")
  })

  it("sends one field when it is left, trimmed", async () => {
    await mount()

    await typeAndLeave(field("bankName")!, "  Guaranty Trust Bank  ")

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({
      bankName: "Guaranty Trust Bank",
    })
  })

  /**
   * A HALF-TYPED ACCOUNT NUMBER IS NOT SENT, and the drawn sentence says why.
   *
   * The server refuses anything that is not exactly ten digits, so a client
   * that committed every intermediate value would refuse an operator nine
   * times for typing correctly. The words are the controller's own
   * `SAY_ACCOUNT_NUMBER`, spelled out here rather than imported.
   */
  it("says the drawn sentence and sends nothing while the number is short", async () => {
    await mount({
      bank: {
        name: "Zenith Bank",
        accountNumber: "101234567",
        accountName: "KASU Bursary Account",
      },
    })

    expect(text()).toContain(
      "Enter the 10-digit account number — students copy it from their app."
    )

    await typeAndLeave(field("bankAccountNumber")!, "20123")

    expect(mocks.save).not.toHaveBeenCalled()
  })

  it("sends the number once it is ten digits", async () => {
    await mount()

    await typeAndLeave(field("bankAccountNumber")!, "2012345678")

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({
      bankAccountNumber: "2012345678",
    })
  })

  /**
   * THE OTHER SENTENCE, chosen as the canvas chooses it (:39) and as the
   * controller chooses it: the bank-and-name one when the number is fine and
   * something else is missing. One error slot, two sentences — not two states.
   */
  it("asks for the bank and the name when those are what is missing", async () => {
    await mount({
      bank: {
        name: null,
        accountNumber: "1012345678",
        accountName: null,
      },
    })

    expect(text()).toContain("Students need the bank and account name to pay.")
    expect(text()).not.toContain("Enter the 10-digit account number")
  })

  it("says nothing once the account is named in full", async () => {
    await mount()

    expect(text()).not.toContain("Enter the 10-digit account number")
    expect(text()).not.toContain("Students need the bank and account name")
  })
})

describe("the ways to pay", () => {
  it("draws the server's set with the canvas's labels", async () => {
    await mount()

    expect(text()).toContain("Bank transfer")
    expect(text()).toContain("Cash at the bursary")
    expect(text()).toContain("POS at the bursary")
  })

  it("unchecks one and sends the remaining set", async () => {
    await mount()

    await act(async () => {
      buttonsNamed("Cash at the bursary")[0]?.click()
    })

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({
      waysToPay: ["transfer", "pos"],
    })
  })

  /**
   * AND THE LAST ONE CANNOT BE UNCHECKED (:41/:150).
   *
   * The refusal is the drawn sentence, which the controller also holds as
   * `SAY_A_WAY_TO_PAY` and answers as COLLECTION_NO_WAY_TO_PAY for any client
   * that does not draw this. Nothing is sent, which is the half that matters:
   * a request would leave a school with no way for a student to pay it.
   */
  it("refuses to uncheck the last way to pay, and sends nothing", async () => {
    await mount({ waysToPay: ["transfer"] })

    await act(async () => {
      buttonsNamed("Bank transfer")[0]?.click()
    })

    expect(mocks.toastError).toHaveBeenCalledWith(
      "Keep at least one way to pay."
    )
    expect(mocks.save).not.toHaveBeenCalled()
  })
})

describe("the Qverse access fee", () => {
  it("draws both ways, in the canvas's words", async () => {
    await mount()

    expect(text()).toContain("Qverse access fee")
    expect(text()).toContain("The school pays Qverse an invoice")
    expect(text()).toContain("Students pay the access fee to Qverse online")
  })

  /**
   * KOBO IN, NAIRA ON SCREEN — and never the minor units.
   *
   * 750000 kobo is ₦7,500. The failure mode is a factor of a hundred on a
   * figure a school is invoiced against, and "a number appears" is true either
   * way, so the raw value is asserted absent from the whole card.
   */
  it("shows the stored kobo as the drawn naira figure", async () => {
    await mount()

    expect(text()).toContain("Per registered student, per session")
    expect(field("access-rate")?.value).toBe("₦7,500")
    expect(text()).not.toContain("750000")
  })

  it("writes the edited naira back as kobo", async () => {
    await mount()

    await typeAndLeave(field("access-rate")!, "₦8,000")

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({ accessRateMinor: 800000 })
  })

  it("keeps a kobo fraction rather than reading it as naira", async () => {
    await mount()

    await typeAndLeave(field("access-rate")!, "₦7,500.50")

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({ accessRateMinor: 750050 })
  })

  it("sends nothing when the figure has not moved", async () => {
    await mount()

    await typeAndLeave(field("access-rate")!, "₦7,500")

    expect(mocks.save).not.toHaveBeenCalled()
  })

  /**
   * THE RATE IS DRAWN ONLY ON `invoice` (:44). On online access there is no
   * invoice to rate — students pay Qverse directly — and the server keeps the
   * stored figure through the switch, so a school that moves back is not asked
   * for it again.
   */
  it("hides the rate once students pay the access fee online", async () => {
    await mount({ accessVia: "online" })

    expect(text()).not.toContain("Per registered student, per session")
    expect(field("access-rate")).toBeNull()
  })

  it("switches the access way on a press", async () => {
    await mount()

    await act(async () => {
      buttonsNamed("Students pay the access fee to Qverse online")[0]?.click()
    })

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({ accessVia: "online" })
  })
})

describe("what the choice does (:47)", () => {
  it("draws the canvas's four effect cards", async () => {
    await mount()

    expect(text()).toContain("Students pay the school")
    expect(text()).toContain("Payments are recorded here")
    expect(text()).toContain("Gates still apply")
    expect(text()).toContain("No remittance statements")
  })

  it("names the invoiced figure and the gate that still applies", async () => {
    await mount()

    expect(text()).toContain(
      "Qverse invoices KASU ₦7,500 per registered student each session."
    )
    expect(text()).toContain(
      "The LMS locks and results are held until the list marks the fee paid."
    )
  })

  it("says the list or API once the school's own system reports", async () => {
    await mount({ mode: "api" })

    expect(text()).toContain(
      "The LMS locks and results are held until the list or API marks the fee paid."
    )
  })

  it("excepts the access fee from the no-card-payments line", async () => {
    await mount({ accessVia: "online" })

    expect(text()).toContain(
      "The app shows KASU's account and the bursary. No card payments through Qverse, except the access fee."
    )
    expect(text()).toContain(
      "Qverse keeps the access fee students pay online; nothing else passes through Qverse."
    )
  })
})

describe("a reader with no grant", () => {
  /**
   * `canSet` IS `infrastructure.manage`, and the canvas does not offer the
   * mode chips at all without it (:30) — the pill and the sentence still say
   * what the school is on, which is what a reader is there for.
   */
  it("is not offered the mode at all", async () => {
    mocks.can.mockReturnValue(false)
    await mount()

    expect(text()).toContain("SCHOOL COLLECTS · MANUAL")
    expect(text()).not.toContain("School collects · uploads a paid list")
    expect(host.querySelectorAll('[role="radiogroup"]')).toHaveLength(1)
  })

  it("cannot type into the bursary account or the rate", async () => {
    mocks.can.mockReturnValue(false)
    await mount()

    expect(field("bankName")?.disabled).toBe(true)
    expect(field("bankAccountNumber")?.disabled).toBe(true)
    expect(field("bankAccountName")?.disabled).toBe(true)
    expect(field("access-rate")?.disabled).toBe(true)
  })

  it("cannot press a way to pay or an access way", async () => {
    mocks.can.mockReturnValue(false)
    await mount()

    for (const label of [
      "Bank transfer",
      "Cash at the bursary",
      "POS at the bursary",
      "The school pays Qverse an invoice",
      "Students pay the access fee to Qverse online",
    ]) {
      expect(buttonsNamed(label)[0]?.disabled, label).toBe(true)
    }
  })

  /**
   * AND HIDING A CONTROL IS NOT THE CONTROL. The API enforces both grants
   * independently; this only stops a reader being invited to try. So the
   * refusal path is still the server's, which is why nothing here asserts a
   * client-side message for it.
   */
  it("still shows the account it cannot edit", async () => {
    mocks.can.mockReturnValue(false)
    await mount()

    expect(field("bankAccountNumber")?.value).toBe("1012345678")
  })
})

/**
 * B139 §6a's THREE READ STATES.
 *
 * This slot held two sentences this file wrote, and both docblocks said so:
 * "the only copy on this screen Design did not write — so they are the first
 * thing to replace if it ever treats these states". §6a treats them, and the
 * three cases below are the three it draws.
 */
/**
 * B139 §6a items 2, 3 and 4 — the three the panel draws rather than says.
 */
describe("§6a · what the panel gained", () => {
  /*
   * ITEM 4 · WHO CHOSE IT. The pair is what discriminates: a school nobody has
   * chosen for says so, and one that has been names the account and the
   * instant. Either alone would pass with the line hard-coded.
   */
  it("says nobody has chosen when nobody has", async () => {
    await mount({ setAt: null, setBy: null })

    expect(text()).toContain("Not set yet · Qverse collects online by default")
  })

  /*
   * AND SO DOES A CONSOLE SERVED AHEAD OF THE API THAT ANSWERS THESE.
   *
   * Both fields arrive with one API deploy; before it they are `undefined`,
   * not null, and `undefined === null` is false — so a strict check would
   * reach `setByLine(undefined, …)` and draw "Set by undefined" on a live
   * school's drawer. There is no ordering in which that is acceptable, so the
   * check is nullish and this is the case that holds it there.
   */
  it("says nobody has chosen when the API has not shipped the fields yet", async () => {
    await mount({ setAt: undefined, setBy: undefined })

    expect(text()).toContain("Not set yet · Qverse collects online by default")
    expect(text()).not.toContain("undefined")
  })

  it("names who chose it and when, in the console's own date spelling", async () => {
    await mount({
      setAt: "2025-09-11T09:00:00+00:00",
      setBy: "T. Banda",
    })

    // 10:00 in Lagos, which is the only clock this console prints.
    expect(text()).toContain("Set by T. Banda · 11 Sep 2025 · 10:00")
  })

  /*
   * ITEM 3 · THE RATE'S REFUSAL. Over the server's ceiling, nothing is sent
   * and the sentence says so — which is the whole reason it can end "Nothing
   * was saved." and be true.
   */
  it("refuses a rate over the ceiling without sending it", async () => {
    await mount()

    await keyInAndLeave(field("access-rate")!, "₦2,000,000")

    expect(mocks.save).not.toHaveBeenCalled()
    expect(text()).toContain(
      "The access fee can't be more than ₦1,000,000. Nothing was saved."
    )
    // §6a: "The figure stays in the field." A field put back to the stored
    // value would leave the operator reading ₦7,500 under a sentence about a
    // number they can no longer see.
    expect(field("access-rate")?.value).toBe("₦2,000,000")
  })

  it("sends a rate at the ceiling, which is not over it", async () => {
    await mount()

    await typeAndLeave(field("access-rate")!, "₦1,000,000")

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({
      accessRateMinor: 100000000,
    })
    expect(text()).not.toContain("Nothing was saved.")
  })

  /*
   * ITEM 2 · THE PAID LIST HAS NO ENDPOINT YET. Drawn where a list is how a
   * fee gets marked paid, and not on `qverse`, where there is no list — the
   * pair again, since a note drawn everywhere would pass the first half.
   */
  it("says where to send the paid list while the school collects", async () => {
    await mount({ mode: "manual" })

    expect(text()).toContain(
      "Uploading the paid list opens in the next Qverse update. Until then, send the list to support@qverselearning.org."
    )
  })

  it("says nothing about a paid list while Qverse holds the money", async () => {
    await mount({ mode: "qverse", schoolCollects: false })

    expect(text()).not.toContain("Uploading the paid list")
  })
})

describe("before the answer arrives", () => {
  const render = async () => {
    await act(async () => {
      root.render(
        createElement(FeeCollectionPanel, { tenantId: 11, short: "KASU" })
      )
    })
  }

  it("says §6a's loading line, and nothing else", async () => {
    mocks.collection.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      error: null,
    })

    await render()

    // "Loading…", with no other copy — §6a's words for the whole state.
    expect(text()).toBe("Loading…")
  })

  /*
   * THE GRANT IS READ OFF THE ENVELOPE, which is why the fixture carries one:
   * `EnsurePlatformPermission` answers `error.code = MISSING_PERMISSION` with
   * `error.permission` beside it, and a fixture holding only a `message` would
   * have exercised the generic failure while appearing to test the refusal.
   */
  it("names the grant to ask a platform owner for", async () => {
    mocks.collection.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: {
        status: 403,
        data: {
          message: "This action requires the infrastructure.read permission.",
          error: {
            code: "MISSING_PERMISSION",
            permission: "infrastructure.read",
          },
        },
      },
    })

    await render()

    expect(text()).toBe(
      "Your role can't see this. Ask a platform owner for Infrastructure · view."
    )
  })

  /*
   * AND ANYTHING ELSE OFFERS A RETRY, which the refusal above must not: a 403
   * is not fixed by asking again, and a button that implied otherwise would
   * send an operator round a loop instead of to a platform owner.
   */
  it("offers a retry for a read that merely failed", async () => {
    mocks.collection.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { status: 500, data: { message: "Server Error" } },
    })

    await render()

    expect(text()).toContain("This didn't load. Try again.")
    expect(text()).toContain("Try again")
  })
})

/**
 * B144 §B7's second bullet — "The paid-list note sits ABOVE the effects
 * cards."
 *
 * It already does, and nothing asserted it, which is the only reason this
 * exists: the note and the four effects cards are siblings in one column, so
 * the order is a line's position in a JSX fragment and an edit anywhere near
 * it can swap them silently. §B7 rules the order, so it is pinned.
 *
 * ORDER READ OFF THE RENDERED TREE, not off the source: a source scan would
 * pass on a fragment that never renders, and this note is drawn only for the
 * two modes where a paid list is how a fee gets marked paid.
 */
describe("B144 §B7 — where the paid-list note sits", () => {
  const seen = (said: string) => text().indexOf(said)

  it("comes before the effects cards", async () => {
    await mount({ mode: "manual" })

    const note = seen("Uploading the paid list opens in the next Qverse update")

    expect(note).toBeGreaterThan(-1)

    /*
     * THE FIRST EFFECTS CARD'S OWN TITLE, so the assertion survives a change
     * to the note's wording and to the other three cards. `effectsDrawn`
     * composes the four from the mode, and "Students pay the school" is the
     * first in the canvas's order.
     */
    const firstCard = seen("Students pay the school")

    expect(firstCard).toBeGreaterThan(-1)
    expect(note).toBeLessThan(firstCard)
  })

  it("is not drawn at all when Qverse collects", async () => {
    /* No list exists on `qverse`, so there is nothing to sit above. */
    await mount({ mode: "qverse" })

    expect(text()).not.toContain(
      "Uploading the paid list opens in the next Qverse update"
    )
  })
})
