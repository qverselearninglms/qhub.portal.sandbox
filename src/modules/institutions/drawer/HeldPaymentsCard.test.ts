import { describe, expect, it } from "vitest"

import {
  heldConfirmBody,
  heldFee,
  heldFigures,
  heldPayer,
  heldReceived,
  heldRefundLine,
  heldSinceLine,
  heldStatus,
} from "@/modules/institutions/drawer/HeldPaymentsCard"
import type { HeldPayment } from "@/modules/platform-held-payments/types"

/**
 * The card's sentences — S7.10's "Held payments" (gateway.js:203-207).
 *
 * HeldPaymentsCard.test.tsx presses the button; this holds the words.
 */
function held(over: Partial<HeldPayment> = {}): HeldPayment {
  return {
    paymentId: 9001,
    reference: "PAY-UL-88120",
    payer: { name: "Chinedu Okafor", identifier: "UNILAG/2026/04412" },
    fee: { name: "Tuition fee" },
    expectedMinor: 185_000_00,
    receivedMinor: 180_000_00,
    gatewayUnreadable: false,
    heldSince: "2026-10-11T09:12:00+01:00",
    refundedMinor: null,
    refundedAt: null,
    ...over,
  } as HeldPayment
}

describe("§ who and what the row names", () => {
  it("joins the payer and the matric as drawn", () => {
    expect(heldPayer(held())).toBe("Chinedu Okafor · UNILAG/2026/04412")
  })

  /**
   * A PAYER WITH NO ADMISSION RECORD HAS NO MATRIC, and the server emits
   * null rather than inventing one — so the segment goes with its
   * separator rather than leaving "Chinedu Okafor · ".
   */
  it("drops the matric when the payer has none", () => {
    expect(
      heldPayer(held({ payer: { name: "Chinedu Okafor", identifier: null } }))
    ).toBe("Chinedu Okafor")
  })

  it("says so when even the name is missing", () => {
    expect(heldPayer(held({ payer: { name: "  ", identifier: null } }))).toBe(
      "Unknown payer"
    )
  })

  /** A fee deleted after the payment was taken still renders a row. */
  it("names a deleted fee rather than rendering a blank", () => {
    expect(heldFee(held({ fee: { name: null } }))).toBe(
      "Fee no longer on the schedule"
    )
  })
})

describe("§ the two figures", () => {
  it("reads billed and received, both in naira", () => {
    expect(heldFigures(held())).toBe("billed ₦185,000 · received ₦180,000")
  })

  /**
   * "UNREADABLE" AND NOT A ZERO. The gateway sometimes reports no amount,
   * and a money surface may never print a guessed figure — which is why
   * this is a word rather than a fallback number.
   */
  it("says unreadable when the gateway reported no amount", () => {
    expect(heldReceived(held({ receivedMinor: null }))).toBe("unreadable")
    expect(heldFigures(held({ receivedMinor: null }))).toBe(
      "billed ₦185,000 · received unreadable"
    )
  })

  it("does not read a zero as unreadable", () => {
    expect(heldReceived(held({ receivedMinor: 0 }))).toBe("₦0")
  })
})

describe("§ the status, and what it actually means", () => {
  it("is held and warn-toned while nothing has been refunded", () => {
    expect(heldStatus(held())).toEqual({
      label: "HELD · AMOUNT MISMATCH",
      tone: "var(--warn)",
    })
  })

  /**
   * THE REFUNDED ROW IS REACHED BY THE GATEWAY, NOT BY THIS CARD.
   *
   * `refundedAt` populates only when the hold's mismatch run carries
   * `gateway_refund` — the provider sent the money back itself. A refund
   * recorded from this console moves the payment to REFUNDED, and a
   * payment that is not PENDING is not held, so it LEAVES the queue
   * instead of appearing in it marked refunded as the canvas's fixture
   * shows.
   */
  it("is refunded and muted once the gateway has sent it back", () => {
    expect(
      heldStatus(held({ refundedAt: "2026-10-12T08:00:00+01:00" }))
    ).toEqual({ label: "REFUNDED", tone: "var(--txt3)" })
  })
})

describe("§ the two moments", () => {
  it("prints when it was held, in Lagos", () => {
    expect(heldSinceLine(held())).toBe("Held 11 Oct 2026 · 09:12")
  })

  it("says nothing when the moment cannot be read", () => {
    expect(heldSinceLine(held({ heldSince: null }))).toBe("")
    expect(heldSinceLine(held({ heldSince: "not a date" }))).toBe("")
  })

  it("prints the gateway's refund with its figure", () => {
    expect(
      heldRefundLine(
        held({
          refundedAt: "2026-10-12T08:00:00+01:00",
          refundedMinor: 180_000_00,
        })
      )
    ).toBe("Refunded 12 Oct 2026 · 08:00 · ₦180,000")
  })

  /**
   * A REFUND WHOSE AMOUNT THE GATEWAY DID NOT REPORT KEEPS ITS DATE and
   * carries the drawn words instead of a figure — the date IS measured, and
   * a guessed amount is the one thing a money surface may not print.
   */
  it("carries the drawn words when the figure was not reported", () => {
    expect(
      heldRefundLine(
        held({ refundedAt: "2026-10-12T08:00:00+01:00", refundedMinor: null })
      )
    ).toBe("Refunded 12 Oct 2026 · 08:00 · amount not reported by the gateway")
  })

  it("says nothing on a row that was never refunded", () => {
    expect(heldRefundLine(held())).toBe("")
  })
})

describe("§ the confirm", () => {
  /** The drawn body, whole — it is the only statement of what this act is. */
  it("names what arrived and what the act does not do", () => {
    expect(heldConfirmBody(held())).toBe(
      "The bursary has paid back what arrived (₦180,000) outside Qverse. This is a record only — no money moves through Qverse, and it never appears on a remittance statement."
    )
  })

  it("has its own branch for an amount nobody can read", () => {
    expect(heldConfirmBody(held({ receivedMinor: null }))).toContain(
      "(the gateway didn't report an amount)"
    )
  })
})
