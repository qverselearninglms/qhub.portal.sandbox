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
  lockApplies: boolean
  inUse: string
}

/*
 * THE SHARED CONFIRM, STUBBED — the house pattern (InstitutionDrawer.test.ts:41,
 * HeldPaymentsCard.test.tsx:29). `useConfirm` throws outside its provider, and
 * this suite renders the card to a string with no tree around it.
 *
 * It answers FALSE, so nothing here can press through the typed confirmation
 * by accident; what the dialog is asked for is asserted on the pure copy in
 * short-name-drawn.test.ts, and the predicate in short-name-row-state.test.ts.
 */
vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

let answer: ShortName | undefined

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer, isLoading: answer === undefined }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: vi.fn() }),
}))

async function render(state: ShortName | undefined): Promise<string> {
  answer = state
  const { ShortNameCard } = await import("./ShortNameCard")

  return renderToStaticMarkup(
    createElement(ShortNameCard, {
      tenantId: 7,
      school: "Kaduna State University",
    })
  )
}

describe("the short name card", () => {
  it("shows an unconfirmed school its derived initials, marked as a suggestion", async () => {
    const html = await render({
      shortName: null,
      derived: "KSU",
      confirmed: false,
      confirmedAt: null,
      statementCount: 0,
      lockApplies: false,
      inUse: "",
    })

    expect(html).toContain("Suggested")
    expect(html).not.toContain("Confirmed")

    // The derived value is what the field and the preview show, because that
    // is what statements WILL read until somebody changes it.
    expect(html).toContain("KSU")
    // B208 ask 6 Q3: the wizard's verb, "Use {short}", replaces the canvas's
    // "Confirm" — one voice for one field.
    expect(html).toContain("Use KSU")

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
      lockApplies: false,
      inUse: "",
    })

    expect(html).toContain("Use KASU")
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
      lockApplies: false,
      inUse: "",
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
      lockApplies: false,
      inUse: "",
    })

    expect(html).toContain("✓ Confirmed")
    expect(html).toContain("KASU")
    expect(html).toContain("Use KASU")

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
      lockApplies: false,
      inUse: "",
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
      lockApplies: false,
      inUse: "",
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
      lockApplies: false,
      inUse: "",
    })

    expect(html).not.toContain("Locked")
    expect(html).not.toContain("🔒")
    // Still editable: a confirmed name with no statements behind it is not
    // locked, and `confirmed` is a different fact from `statementCount`.
    expect(html).toContain("<input")
    expect(html).toContain("Use KASU")
  })

  it("draws the chip, with the server's own count, once statements exist", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 4,
      lockApplies: true,
      inUse: "KSU",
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
      lockApplies: true,
      inUse: "KSU",
    })

    expect(html).not.toContain("<input")
    /*
     * ASSERTED ON THE ABSENCE OF A BUTTON AT ALL, not on a label. The labels
     * moved once already (B208 Q3 replaced Save/Confirm with "Use {short}"),
     * and an assertion that names one goes quietly true when the next rename
     * lands while the field it guards is still there to be refused.
     */
    expect(html).not.toContain("<button")
  })

  /*
   * IT PLURALISES NOW, AND THE VERB AGREES — B208 ask 6 Q5.
   *
   * THIS TEST PINNED THE OPPOSITE, and its reasoning is worth keeping as a
   * record of how the wrong answer looked right. It read: "A conditional 's'
   * was tried here and removed: it is authored copy, and it produces worse
   * grammar than the drawing, since 'use' would have to agree as well. The
   * agreement is Design's to settle." Correct that a trailing "s" is not the
   * fix, and wrong that the drawing therefore stands — "use" DOES have to
   * agree, so the whole clause switches.
   *
   * It was not Design's to settle either; it was already settled. The
   * standing rule is `RULINGS_B117.md` §1: "choose singular at n = 1 and
   * plural otherwise", with §2 adding that the verb agrees with the count.
   * `TenantShortName.php:140-147` had already applied it to THIS lock on the
   * backend, so the two halves of one feature disagreed about grammar.
   */
  it("agrees with a single statement, verb included", async () => {
    const html = await render({
      shortName: "KASU",
      derived: "KSU",
      confirmed: true,
      confirmedAt: null,
      statementCount: 1,
      lockApplies: true,
      inUse: "KSU",
    })

    expect(html).toContain("🔒 Locked — 1 statement uses it")
    expect(html).not.toContain("1 statements use it")
  })

  /*
   * THE RESCUE ROW — B208 ask 6 Q1.
   *
   * THE DEFECT IT ANSWERS: a school whose lock binds and that never confirmed
   * a name had its field replaced by a chip reading "Locked", so there was
   * nothing to press — permanently. Student IDs and go-live stayed shut on a
   * school that had done nothing wrong.
   */
  describe("a school locked out of its own short name", () => {
    /*
     * `derived` AND `inUse` MUST DIFFER HERE, or this whole block proves
     * nothing about which one the button offers. A mutation that swapped the
     * rescue press to the derived name survived a fixture where both read
     * "KSU". The canvas's own school is University of Nairobi, whose initials
     * give UN while its statements went out as UON — the two are different by
     * construction, which is the case that matters: the rescue row exists to
     * offer the value the DOCUMENTS carry, not the one the name implies.
     */
    const nairobi = {
      shortName: null,
      derived: "UN",
      confirmed: false,
      confirmedAt: null,
      statementCount: 3,
      lockApplies: true,
      inUse: "UON",
    }

    it("offers the segment its statements already carry", async () => {
      const html = await render(nairobi)

      expect(html).toContain("Use UON")
      expect(html).toContain("In use · not confirmed")
      expect(html).toContain(
        "3 statements already carry UON. Using it changes nothing already sent"
      )

      // THE HALF THE FIXTURE EXISTS FOR: not the derived name. A school is
      // rescued onto the segment its statements carry, or it is not rescued.
      expect(html).not.toContain("Use UN<")
      expect(html).not.toContain(">UN<")
    })

    /*
     * AND THE LOCK LINE GOES. A chip saying "Locked" beside a button offering
     * a way out contradicts it, which is the whole reason Q1 has the rescue
     * chip REPLACE the lock line rather than join it.
     */
    it("drops the lock line it contradicts", async () => {
      const html = await render(nairobi)

      expect(html).not.toContain("🔒")
      expect(html).not.toContain("Locked")
    })

    /*
     * NO FIELD AND NO FREE TEXT: `inUse` is the only value the write will
     * accept here, so a field would be a box whose every other value earns a
     * 409.
     */
    it("takes the field away, since one value is admissible", async () => {
      expect(await render(nairobi)).not.toContain("<input")
    })

    /*
     * THE BUTTON IS LIVE. The defect was a row drawn correctly and dead; this
     * is the half that a predicate-level assertion cannot see.
     */
    it("leaves the press reachable", async () => {
      expect(await render(nairobi)).not.toContain("disabled")
    })

    /*
     * THE HELP LINE GOES TOO. "Set it before the first statement is issued"
     * is advice this school can no longer take, and its warning about "two
     * reference prefixes" is exactly what this press AVOIDS.
     */
    it("drops the help line that no longer applies", async () => {
      const html = await render(nairobi)

      expect(html).not.toContain("Set it before the first statement is issued")
      expect(html).not.toContain("two reference prefixes")
    })
  })

  /*
   * THE STOOD-DOWN ROW — B208 ask 6, "The stood-down state".
   *
   * Statements exist, but the segment they carry cannot be kept, so the lock
   * has nothing to protect and stands down. The school gets the ORDINARY
   * field back, plus the sentence explaining why its references will change.
   */
  describe("a school whose lock stood down", () => {
    const addis = {
      shortName: null,
      derived: "Y",
      confirmed: false,
      confirmedAt: null,
      statementCount: 4,
      lockApplies: false,
      inUse: "Y",
    }

    it("gives the field back", async () => {
      const html = await render(addis)

      expect(html).toContain("<input")
      expect(html).not.toContain("🔒")
      expect(html).not.toContain("In use · not confirmed")
    })

    it("says what went out and what will change", async () => {
      const html = await render(addis)

      expect(html).toContain("Statements went out as RS-Y-…")
      expect(html).toContain("the 4 statements already sent stay as they are")
    })

    /*
     * THE WARN LINE REPLACES THE HELP LINE rather than joining it: leaving
     * both would tell this school to "set it before the first statement is
     * issued" directly above the sentence explaining that four already went.
     */
    it("replaces the help line instead of contradicting it", async () => {
      const html = await render(addis)

      expect(html).not.toContain("Set it before the first statement is issued")
    })

    /*
     * THE COUNT ALONE CANNOT TELL THESE TWO APART, which is why the card reads
     * `lockApplies` instead of testing `statementCount > 0`. Both schools here
     * have statements behind them and they draw opposite rows.
     */
    it("is not the rescue row, on the same non-zero count", async () => {
      const stood = await render({ ...addis, statementCount: 3, inUse: "Y" })
      const binds = await render({
        ...addis,
        statementCount: 3,
        lockApplies: true,
        inUse: "KSU",
      })

      expect(stood).toContain("<input")
      expect(binds).not.toContain("<input")
      expect(binds).toContain("In use · not confirmed")
      expect(stood).not.toContain("In use · not confirmed")
    })
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})
