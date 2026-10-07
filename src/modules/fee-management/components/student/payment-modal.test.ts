import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * What a payer is told when the school's payment setup is not complete
 * (bundle 80 ruling 2).
 *
 * This modal used to answer a missing checkout URL with bank details whose
 * account number was a constant in this file — the same account shown to
 * every student of every institution. It instructed real payers to send
 * school fees to an account nobody owns.
 *
 * The ruling retires this whole tree once /learn Payments ships; until then
 * the refusal is its only state, so these assertions are about what the file
 * must NOT carry as much as what it must say.
 *
 * Source-read rather than rendered: the suite is node-only, the same shape as
 * payment-history.test.ts beside it.
 */

const SOURCE = readFileSync(
  path.join(
    process.cwd(),
    "src/modules/fee-management/components/student/payment-modal.tsx"
  ),
  "utf8"
)

/** JSX wraps a sentence across lines; the sentence is still one sentence. */
const flat = SOURCE.replace(/\s+/g, " ")

describe("the setup-incomplete state", () => {
  it("says what happened, in the ruled words", () => {
    expect(flat).toContain(
      "Payments are paused — the school&apos;s payment setup isn&apos;t complete. Nothing was charged; try again later."
    )
  })

  it("offers no way to pay — only a way out", () => {
    expect(flat).toContain("setupIncomplete ? ( <Button onClick={handleClose}")
    expect(SOURCE).not.toContain("Done — I have the bank details")
  })
})

describe("what this file must never carry again", () => {
  it("holds no bank account for anyone to send money to", () => {
    expect(SOURCE).not.toContain("2020202020")
    expect(SOURCE).not.toContain("University Bursary Account")
    expect(SOURCE).not.toContain("First Bank of Nigeria")
    expect(SOURCE).not.toMatch(/BANK_DETAILS/)
  })

  it("holds no sort code and no narration instruction", () => {
    expect(SOURCE).not.toMatch(/sortCode|Sort Code/)
    expect(SOURCE).not.toContain("payment narration")
  })

  it("does not show a reference beside 'nothing was charged'", () => {
    // A reference reads as something to quote at a bank. Nothing reached a
    // provider, so there is nothing to quote.
    expect(SOURCE).not.toMatch(/Reference:\s*\w+\.referenceNumber/)
  })
})
