// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiClientError } from "@/lib/clients/apiClient"

/**
 * The held-payment queue MOUNTED — the gate, the three read states, and the
 * confirm that stands between a press and a money record.
 *
 * HeldPaymentsCard.test.ts holds the sentences.
 */
const mocks = vi.hoisted(() => ({
  queue: vi.fn(),
  mark: vi.fn(),
  confirm: vi.fn(),
  /** `infrastructure.read` only by default — a reader who cannot act. */
  grants: { current: ["infrastructure.read"] as string[] },
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: mocks.grants.current,
    can: (permission: string) => mocks.grants.current.includes(permission),
  }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}))

vi.mock(
  "@/modules/platform-held-payments/hooks/use-platform-held-payments",
  () => ({
    useHeldPayments: (tenantId: number) => mocks.queue(tenantId),
    useMarkHeldRefunded: () => mocks.mark(),
  })
)

import { HeldPaymentsCard } from "@/modules/institutions/drawer/HeldPaymentsCard"

const HELD = {
  paymentId: 9001,
  reference: "PAY-UL-88120",
  payer: { name: "Chinedu Okafor", identifier: "UNILAG/2026/04412" },
  fee: { name: "Tuition fee" },
  expectedMinor: 185_000_00,
  receivedMinor: 180_000_00,
  heldSince: "2026-10-11T09:12:00+01:00",
  refundedMinor: null,
  refundedAt: null,
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let marked: ReturnType<typeof vi.fn>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  marked = vi.fn()
  mocks.grants.current = ["infrastructure.read", "settlements.remit"]
  mocks.mark.mockReturnValue({ mutate: marked, isPending: false, error: null })
  mocks.confirm.mockResolvedValue(true)
  mocks.queue.mockReturnValue({
    data: [HELD],
    isPending: false,
    error: null,
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<HeldPaymentsCard tenantId={7} />)
  })
}

function button() {
  return Array.from(host.querySelectorAll("button")).find(
    (b) => b.getAttribute("aria-label") === "Mark PAY-UL-88120 refunded"
  )
}

async function press() {
  await act(async () => {
    button()?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("§ the queue on screen", () => {
  it("reads it for the school it was given", async () => {
    await open()

    expect(mocks.queue).toHaveBeenCalledWith(7)
  })

  it("draws the row's identity, people and figures", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("PAY-UL-88120")
    expect(text).toContain("HELD · AMOUNT MISMATCH")
    expect(text).toContain("Chinedu Okafor · UNILAG/2026/04412 · Tuition fee")
    expect(text).toContain("billed ₦185,000 · received ₦180,000")
    expect(text).toContain("Held 11 Oct 2026 · 09:12")
  })

  it("carries both drawn notes whole", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain(
      "The gateway reported a different amount from the invoice, so the payment wasn't accepted. The bursary refunds what arrived, then marks it here."
    )
    expect(text).toContain(
      "Refunds are records for every provider: the bursary refunds outside Qverse, then marks it refunded. Qverse never calls a provider's refund API."
    )
  })

  it("says Nothing held. for an empty queue", async () => {
    mocks.queue.mockReturnValue({ data: [], isPending: false, error: null })

    await open()

    expect(host.textContent).toContain("Nothing held.")
  })

  /**
   * AND NOT WHILE IT IS READING, nor after the read failed — either would
   * tell an operator this school has nothing held at the one moment the
   * card cannot know it.
   */
  it("holds that sentence back while the read is in flight", async () => {
    mocks.queue.mockReturnValue({
      data: undefined,
      isPending: true,
      error: null,
    })

    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Held payments")
    expect(text).not.toContain("Nothing held.")
  })

  it("shows the refusal instead of that sentence when the read fails", async () => {
    mocks.queue.mockReturnValue({
      data: undefined,
      isPending: false,
      /* THE BODY CARRIES THE WORDS. With a numeric status, `serverWords`
         deliberately ignores the top-level `.message` — apiClient puts HTTP
         status text there ("Conflict", "Server error (500)") — so an error
         built without a body renders the generic fallback and proves
         nothing about rendering the server's sentence. The real refusals
         answer `{message, error:{code}}`; so do these. */
      error: new ApiClientError("Nope", undefined, 500, { message: "Nope" }),
    })

    await open()

    const text = host.textContent ?? ""

    expect(text).not.toContain("Nothing held.")
    expect(text).toContain("Nope")
  })
})

describe("§ who may decide, and what a press does", () => {
  /**
   * THE READ GRANT IS NOT THE ACT GRANT. The queue loads on
   * `infrastructure.read` with the rest of its tab; recording a refund is
   * `settlements.remit`, which the route enforces — so a reader sees the
   * queue and is offered nothing to press rather than a button the server
   * answers 403 to.
   */
  it("offers nothing to press to an operator who can only read the tab", async () => {
    mocks.grants.current = ["infrastructure.read"]

    await open()

    expect(button()).toBeUndefined()
    expect(host.textContent).toContain("PAY-UL-88120")
  })

  it("offers the act to a remit holder", async () => {
    await open()

    expect(button()).toBeDefined()
  })

  /** Nothing to decide on a row the gateway has already refunded. */
  it("offers nothing on a row the gateway refunded itself", async () => {
    mocks.queue.mockReturnValue({
      data: [
        {
          ...HELD,
          refundedAt: "2026-10-12T08:00:00+01:00",
          refundedMinor: 180_000_00,
        },
      ],
      isPending: false,
      error: null,
    })

    await open()

    expect(button()).toBeUndefined()

    const text = host.textContent ?? ""

    expect(text).toContain("REFUNDED")
    expect(text).toContain("Refunded 12 Oct 2026 · 08:00 · ₦180,000")
  })

  /**
   * THE CONFIRM IS NOT DECORATION — it is the only thing between a press
   * and a money record, and its body is the only statement of what the act
   * does. Both are asserted: that it is asked, and with the drawn words.
   */
  it("asks before it records, in the drawn words", async () => {
    await open()
    await press()

    expect(mocks.confirm).toHaveBeenCalledWith({
      title: "Mark PAY-UL-88120 refunded?",
      body: "The bursary has paid back what arrived (₦180,000) outside Qverse. This is a record only — no money moves through Qverse, and it never appears on a remittance statement.",
      label: "Mark refunded",
    })

    expect(marked).toHaveBeenCalledWith({ tenantId: 7, paymentId: 9001 })
  })

  /** AND A REFUSED CONFIRM RECORDS NOTHING. */
  it("records nothing when the confirm is declined", async () => {
    mocks.confirm.mockResolvedValue(false)

    await open()
    await press()

    expect(mocks.confirm).toHaveBeenCalled()
    expect(marked).not.toHaveBeenCalled()
  })

  it("renders the act's own refusal verbatim", async () => {
    mocks.mark.mockReturnValue({
      mutate: marked,
      isPending: false,
      error: new ApiClientError("Conflict", undefined, 409, {
        message:
          "This payment is not held for a decision any more — somebody has already decided it, or a later answer settled it. Open Held payments again to see where it stands.",
        error: { code: "PAYMENT_NOT_HELD" },
      }),
    })

    await open()

    expect(host.textContent).toContain(
      "This payment is not held for a decision any more"
    )
  })
})
