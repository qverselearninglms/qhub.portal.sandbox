import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The short name is the one identity field with money consequences: it prints
 * on every statement reference, receipt and report as `RS-KASU-202610`, so a
 * freshly onboarded school that keeps the DERIVED initials (KSU for Kaduna
 * State University, not KASU) carries them on every document it receives.
 *
 * "Until this card there was NO console control for it anywhere — the
 * provisioning wizard does not carry the field either" stood here and is
 * FALSE: `components/ProvisionInstitutionDialog.tsx:61,72,240,257` carries it,
 * and `TenantController.php:149-150` maps it and stamps the confirmation on
 * provision. This card is where it is CORRECTED, not the only place it is set.
 *
 * These pin the three things the card exists to make visible: that an
 * unconfirmed school is on a SUGGESTION rather than a decision, what the
 * reference will literally read, and the caution about issuing statements —
 * since each statement keeps the name it was issued under.
 *
 * AND THE LOCK, WHICH USED TO BE ASSERTED ABSENT. This file carried a case
 * called "does not draw a lock the server does not enforce", on the stated
 * ground that the response carried no statement count and no refusal fired
 * after the first statement. Both halves are now false — the count is served
 * and a change is refused — so that case asserted the absence of an element
 * that had become buildable, and it went on passing because the fixtures
 * omitted the field it would have read.
 *
 * That is the failure mode worth naming: a withholding guard is only as good
 * as its premise, and a premise about the server has to be re-read when the
 * server moves. It is replaced below by the pair that actually discriminates
 * — no chip at zero, the chip INSTEAD OF THE FIELD above zero.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

type ShortName = {
  shortName: string | null
  derived: string
  confirmed: boolean
  confirmedAt: string | null
  statementCount: number
}

let answer: ShortName | undefined

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer, isLoading: answer === undefined }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: vi.fn() }),
}))

async function render(state: ShortName | undefined): Promise<string> {
  answer = state
  const { ShortNameCard } = await import("./ShortNameCard")

  return renderToStaticMarkup(createElement(ShortNameCard, { tenantId: 7 }))
}

describe("the short name card", () => {
  it("shows an unconfirmed school its derived initials, marked as a suggestion", async () => {
    const html = await render({
      shortName: null,
      derived: "KSU",
      confirmed: false,
      confirmedAt: null,
      statementCount: 0,
    })

    expect(html).toContain("Suggested")
    expect(html).not.toContain("Confirmed")

    // The derived value is what the field and the preview show, because that
    // is what statements WILL read until somebody changes it.
    expect(html).toContain("KSU")
    expect(html).toContain("Confirm")

    /*
     * AND IT IS PRESSABLE. The predicate is asserted in
     * short-name-row-state.test.ts; this is the end-to-end half — that the
     * rendered button is not disabled — because the defect was invisible at
     * the predicate level: the action was drawn, labelled correctly, and dead.
     * An operator who AGREED with the suggestion had to delete a character and
     * retype it to the same string before it would fire.
     */
    expect(html).not.toContain("disabled")
  })

  /*
   * The other side of the same gate: a confirmed row with nothing typed has
   * nothing to submit, so the button must still be dead. Without this, a fix
   * that simply dropped the gate would pass the case above.
   */
  it("leaves the action dead for a confirmed school with nothing typed", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: "2026-10-25T09:00:00Z",
      statementCount: 0,
    })

    expect(html).toContain("Save")
    expect(html).toContain("disabled")
  })

  /*
   * A single-word school derives ONE capital, below the minimum of two — so
   * there is nothing confirmable and pressing could only earn a 422. Measured
   * on the real resolver: Yabatech → Y, Unilag → U.
   */
  it("leaves the action dead when the derived value is not a short name", async () => {
    const html = await render({
      shortName: null,
      derived: "Y",
      confirmed: false,
      confirmedAt: null,
      statementCount: 0,
    })

    expect(html).toContain("Suggested")
    expect(html).toContain("disabled")
  })

  it("shows a confirmed school its own name and the save verb", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: "2026-10-25T09:00:00Z",
      statementCount: 0,
    })

    expect(html).toContain("✓ Confirmed")
    expect(html).toContain("KASU")
    expect(html).toContain("Save")

    // The stored value wins over the derived one — this is the whole point of
    // the field, and showing KSU here would hide that it had been corrected.
    expect(html).not.toContain(">KSU<")
  })

  /**
   * THE REFERENCE PREVIEW IS THE CARD'S REASON TO EXIST. An operator cannot
   * otherwise tell what the short name does, and "KSU" versus "KASU" reads as
   * a typo rather than as the prefix of every statement the school will ever
   * receive.
   */
  it("spells out the reference the name will produce", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 0,
    })

    expect(html).toContain("RS-KASU-202610")
    expect(html).toContain("statement references, receipts and reports")
  })

  it("warns that statements keep the name they were issued under", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 0,
    })

    expect(html).toContain("before the first statement is issued")
    expect(html).toContain("two reference prefixes")
  })

  /*
   * ===================================================================
   * THE LOCK — MI:2515, AND THE FIELD IT REPLACES
   * ===================================================================
   * The canvas's `snEdit` is `!(lockN > 0)`, so the editable row and the
   * locked row are ALTERNATIVES, not neighbours. What shipped left the field
   * open at any count and let the operator discover the rule from a 409 after
   * typing a new name and pressing Save.
   */
  it("draws no lock while nothing has been issued, and keeps the field", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 0,
    })

    expect(html).not.toContain("Locked")
    expect(html).not.toContain("🔒")
    // Still editable: a confirmed name with no statements behind it is not
    // locked, and `confirmed` is a different fact from `statementCount`.
    expect(html).toContain("<input")
    expect(html).toContain("Save")
  })

  it("draws the chip, with the server's own count, once statements exist", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 4,
    })

    expect(html).toContain("🔒 Locked — 4 statements use it")
    expect(html).toContain("KASU")
  })

  /*
   * THE HALF THAT MATTERS. A chip beside a field that still submits is the
   * screen describing a rule it does not apply — which is what a 409 after
   * the press means. Asserted on the input's ABSENCE, and on the verb's.
   */
  it("takes the field away rather than leaving it to be refused", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 4,
    })

    expect(html).not.toContain("<input")
    expect(html).not.toContain("Save")
    expect(html).not.toContain("Confirm</button>")
  })

  /*
   * THE DRAWN STRING DOES NOT PLURALISE, AND THIS PINS THAT. MI:2515 is a
   * fixed "{n} statements use it", so at one statement it reads
   * "1 statements use it". A conditional "s" was tried here and removed: it
   * is authored copy, and it produces worse grammar than the drawing, since
   * "use" would have to agree as well. The agreement is Design's to settle.
   */
  it("carries the drawn string verbatim, plural even at one", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 1,
    })

    expect(html).toContain("🔒 Locked — 1 statements use it")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})
