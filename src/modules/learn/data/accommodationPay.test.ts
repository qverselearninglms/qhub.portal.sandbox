import { describe, expect, it } from "vitest"

import {
  GATEWAY_NOT_CONFIGURED,
  PAY_BUSY_LINE,
  PAY_HELD_LINE,
  PAY_METHODS,
  PAY_PAUSED_LINE,
  PAY_TEST_MODE_LINE,
  payDoneLine,
  payFailedLine,
  payMethodNote,
  payTitle,
} from "@/modules/learn/data/accommodationPay"

/**
 * The pay dialog's copy, both variants.
 *
 * B80 #2's paused sentence is the one string in this lift that is ruled rather
 * than drawn, and the ruling is explicit that it must not be edited to read
 * better — the API ships the same bytes
 * (`GatewayPayerRefusal::PAYER_PAUSED`), and the two drifting apart would show
 * a payer one sentence from the server and another from the client on the same
 * screen. So it is asserted here character for character, and this test is the
 * thing that fails if anybody tidies it.
 */

describe("the paused sentence", () => {
  it("is B80 #2's, character for character", () => {
    expect(PAY_PAUSED_LINE).toBe(
      "Payments are paused — the school's payment setup isn't complete. Nothing was charged; try again later."
    )
  })

  it("says paused, says nothing was charged, and says try again later", () => {
    expect(PAY_PAUSED_LINE).toContain("Payments are paused")
    expect(PAY_PAUSED_LINE).toContain("Nothing was charged")
    expect(PAY_PAUSED_LINE).toContain("try again later")
  })

  it("names neither the provider nor the school as the party at fault", () => {
    expect(PAY_PAUSED_LINE.toLowerCase()).not.toContain("credo")
    expect(PAY_PAUSED_LINE.toLowerCase()).not.toContain("bursary")
  })

  it("is keyed on the code the API sends with it", () => {
    expect(GATEWAY_NOT_CONFIGURED).toBe("GATEWAY_NOT_CONFIGURED")
  })
})

describe("the method chips", () => {
  it("offers the three drawn methods, with the values the API takes", () => {
    expect(PAY_METHODS.map((m) => m.label)).toEqual([
      "Card",
      "Bank transfer",
      "USSD",
    ])
    expect(PAY_METHODS.map((m) => m.value)).toEqual([
      "CARD",
      "BANK_TRANSFER",
      "USSD",
    ])
  })

  it("draws no fourth chip, so GATEWAY is never sent from these surfaces", () => {
    expect(PAY_METHODS).toHaveLength(3)
    expect(PAY_METHODS.map((m) => String(m.value))).not.toContain("GATEWAY")
  })

  it("carries the drawn note for each", () => {
    expect(payMethodNote("CARD")).toBe(
      "Visa, Mastercard or Verve — through the school's payment gateway"
    )
    expect(payMethodNote("BANK_TRANSFER")).toBe(
      "A one-time account number, valid for 30 minutes"
    )
    expect(payMethodNote("USSD")).toBe(
      "Dial the code from the phone linked to your bank"
    )
  })
})

describe("the title", () => {
  it("names the figure until the payment has landed", () => {
    expect(payTitle("choose", "₦180,000")).toBe("Pay ₦180,000")
    expect(payTitle("failed", "₦180,000")).toBe("Pay ₦180,000")
    expect(payTitle("busy", "₦180,000")).toBe("Pay ₦180,000")
    expect(payTitle("paused", "₦180,000")).toBe("Pay ₦180,000")
  })

  it("becomes the receipt's own title once it has", () => {
    expect(payTitle("done", "₦180,000")).toBe("Payment received")
  })
})

describe("the three strings the two dialogs differ in", () => {
  it("keeps the deadline clause on the accommodation dialog only", () => {
    expect(payFailedLine("accommodation")).toBe(
      "Your bank declined the payment — nothing was taken. Try again or use another method; the offer deadline hasn't changed."
    )
    expect(payFailedLine("invoice")).toBe(
      "Your bank declined the payment — nothing was taken. Try again or use another method."
    )
    expect(payFailedLine("invoice")).not.toContain("deadline")
  })

  it("points each receipt at where that receipt lives", () => {
    expect(payDoneLine("accommodation", "HST-1041")).toBe(
      "Receipt HST-1041 — it's in your notifications and on your allocation slip."
    )
    expect(payDoneLine("invoice", "PAY-7-2026-000412")).toBe(
      "Receipt PAY-7-2026-000412 — download it any time from All invoices."
    )
  })

  it("holds the held-amount sentence the Payments page's fifth phase draws", () => {
    expect(PAY_HELD_LINE).toBe(
      "The amount your bank sent doesn't match the fee, so the bursary is reviewing it. You'll be told whether it's accepted or refunded — don't pay again."
    )
    expect(PAY_HELD_LINE).toContain("don't pay again")
  })
})

describe("the two shared lines", () => {
  it("waits on the bank in the canvas's own words", () => {
    expect(PAY_BUSY_LINE).toBe("Waiting for your bank…")
  })

  it("holds the test-mode banner for the day a gateway read drives it", () => {
    expect(PAY_TEST_MODE_LINE).toBe("Test mode — no real money moves.")
  })
})
