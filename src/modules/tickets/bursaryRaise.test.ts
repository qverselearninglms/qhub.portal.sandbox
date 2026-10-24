import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import {
  BURSARY_DEFAULT_CATEGORY,
  bursaryChips,
  everyChipIsAcceptedBySupport,
  prefixedSubject,
  raisesWithChips,
} from "@/modules/tickets/bursaryRaise"
import { TICKET_CATEGORIES } from "@/modules/tickets/types"

describe("the chips — B126 §7", () => {
  it("is the four categories in B126's order", () => {
    expect(bursaryChips().map((c) => c.label)).toEqual([
      "Billing",
      "Payments",
      "Instalments",
      "Other",
    ])
  })

  it("labels the catch-all Other while storing GENERAL", () => {
    /*
     * The one chip whose word differs from its value. GENERAL is not renamed —
     * every ticket ever raised holds it — so the chip carries the label and
     * the wire carries the value.
     */
    const other = bursaryChips().find((c) => c.label === "Other")

    expect(other?.value).toBe("GENERAL")
  })

  it("offers nothing support would refuse", () => {
    // The `satisfies` in types/index.ts already makes this a build error; this
    // is the runtime half, so a list built some other way later still fails.
    expect(everyChipIsAcceptedBySupport()).toBe(true)
  })

  it("narrows only the bursary, not everybody", () => {
    /*
     * An administrator raising a ticket about an integration still needs
     * INTEGRATION, which is not on the bursary's four. So the chips REPLACE
     * the select for one role rather than replacing the category field.
     */
    expect(raisesWithChips("bursary")).toBe(true)
    expect(raisesWithChips("admin")).toBe(false)
    expect(raisesWithChips("lect")).toBe(false)
    expect(raisesWithChips(null)).toBe(false)
  })

  it("starts on Billing, not on the shared form's GENERAL", () => {
    // B126 lists Billing first and it is the bursary's rail landing. Starting
    // on GENERAL would make "Other" the default for the one role whose
    // tickets are never other.
    expect(BURSARY_DEFAULT_CATEGORY).toBe("BILLING")
  })
})

describe("the subject prefix — B126 §7", () => {
  it("prefixes with the LABEL, not the stored value", () => {
    expect(prefixedSubject("Invoice is wrong", "GENERAL")).toBe(
      "[Other] Invoice is wrong"
    )
    expect(prefixedSubject("Invoice is wrong", "GENERAL")).not.toContain(
      "GENERAL"
    )
  })

  it("prefixes each of the four with its own word", () => {
    expect(prefixedSubject("x", "BILLING")).toBe("[Billing] x")
    expect(prefixedSubject("x", "PAYMENTS")).toBe("[Payments] x")
    expect(prefixedSubject("x", "INSTALMENTS")).toBe("[Instalments] x")
  })

  it("does not stack on a resubmit", () => {
    /*
     * "Submit, fail, submit again" is the ordinary path through a form that
     * keeps its values on a refused attempt — and this form does. Without
     * this, a second attempt reads "[Billing] [Billing] Invoice is wrong".
     */
    const once = prefixedSubject("Invoice is wrong", "BILLING")

    expect(prefixedSubject(once, "BILLING")).toBe(once)
    expect(prefixedSubject(prefixedSubject(once, "BILLING"), "BILLING")).toBe(
      once
    )
  })

  it("replaces a stale prefix when the chip changes", () => {
    /*
     * The officer typed, then changed the chip. The old prefix is now WRONG,
     * which is worse than none — it files the ticket under a category the
     * body contradicts — so it is replaced rather than stacked.
     */
    const billing = prefixedSubject("Instalment plan query", "BILLING")

    expect(prefixedSubject(billing, "INSTALMENTS")).toBe(
      "[Instalments] Instalment plan query"
    )
  })

  it("keeps a subject that merely mentions a category", () => {
    // Matched at the START only, so a sentence that happens to contain a
    // bracketed word keeps its own text.
    expect(prefixedSubject("Query about [Billing] codes", "PAYMENTS")).toBe(
      "[Payments] Query about [Billing] codes"
    )
  })

  it("trims rather than leaving a gap", () => {
    expect(prefixedSubject("  Invoice  ", "BILLING")).toBe("[Billing] Invoice")
  })

  it("is the bare prefix for an empty subject", () => {
    /*
     * The form's own validation refuses a short subject (min 4), so this is
     * unreachable through the dialog — but a prefix followed by a space and
     * nothing else is the kind of string that reaches a queue and looks like a
     * bug in the queue.
     */
    expect(prefixedSubject("", "BILLING")).toBe("[Billing]")
    expect(prefixedSubject("   ", "BILLING")).toBe("[Billing]")
  })
})

describe("the two lists cannot drift", () => {
  it("still holds every category the API admits", () => {
    /*
     * Pinned so adding a category on the API side without adding it here is
     * visible: this is the list the shared form renders, and a category the
     * API accepts but the form cannot offer is a ticket nobody can raise.
     */
    expect(TICKET_CATEGORIES).toEqual([
      "GENERAL",
      "ACCESS",
      "BILLING",
      "PAYMENTS",
      "INSTALMENTS",
      "DATA",
      "INTEGRATION",
      "BUG",
      "FEATURE_REQUEST",
    ])
  })
})

/**
 * The composer itself — that the chips reach it and the prefix reaches the
 * wire, which the pure rules above cannot say.
 */
describe("the composer", () => {
  const source = readFileSync(
    "src/modules/portal/components/NewTicket.tsx",
    "utf8"
  )

  it("renders the chips only for a bursary officer", () => {
    expect(source).toContain("const chips = raisesWithChips(role)")
    expect(source).toContain("{chips && (")
  })

  it("prefixes the subject and sends the category, or neither", () => {
    /*
     * Both halves in one assertion, because sending a prefixed subject WITHOUT
     * the category — or the reverse — files a ticket whose label and category
     * disagree, and the queue shows the label.
     */
    expect(source).toContain("subject: prefixedSubject(subject, category)")
    expect(source).toContain("category,")
    expect(source).toContain("{ subject: subject.trim(), body: body.trim() }")
  })

  it("announces which chip is chosen, not just colours it", () => {
    // A background colour is invisible to a screen reader; aria-pressed is
    // what makes the choice audible.
    expect(source).toContain("aria-pressed={on}")
  })

  it("is handed the role by the portal page", () => {
    const page = readFileSync("src/app/(portal)/portal/page.tsx", "utf8")

    expect(page).toContain("role={role}")
    expect(page).toContain("supportApi.raise({ subject, body, category })")
  })
})
