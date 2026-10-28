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

  it("offers the three modes in the canvas's order and words", async () => {
    await mount()

    expect(
      Array.from(host.querySelectorAll('[role="radio"]'))
        .map((chip) => chip.textContent)
        .slice(0, 3)
    ).toEqual([
      "Qverse collects online",
      "School collects · uploads a paid list",
      "School collects · payment API",
    ])
  })

  it("switches the mode on a press, sending only that key", async () => {
    await mount()

    await act(async () => {
      buttonsNamed("School collects · payment API")[0]?.click()
    })

    expect(mocks.save.mock.calls[0]?.[0]).toEqual({ mode: "api" })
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

describe("before the answer arrives", () => {
  it("says it is reading", async () => {
    mocks.collection.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      error: null,
    })

    await act(async () => {
      root.render(
        createElement(FeeCollectionPanel, { tenantId: 11, short: "KASU" })
      )
    })

    expect(text()).toContain("Reading how this school collects its fees…")
  })

  it("says so in the server's words when the read is refused", async () => {
    mocks.collection.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: {
        status: 403,
        data: { message: "You do not have the infrastructure.read grant." },
      },
    })

    await act(async () => {
      root.render(
        createElement(FeeCollectionPanel, { tenantId: 11, short: "KASU" })
      )
    })

    expect(text()).toBe("You do not have the infrastructure.read grant.")
  })
})
