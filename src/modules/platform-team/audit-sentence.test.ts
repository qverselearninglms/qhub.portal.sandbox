import { describe, expect, it } from "vitest"

import {
  AUDIT_RECORDED,
  auditActionLine,
  auditSentence,
} from "@/modules/platform-team/audit-sentence"

/**
 * What a fleet audit row says — B144 §G3.
 *
 * These moved here from `PlatformAuditPanel.test.ts` when §G3 gave three of
 * the sentences an operand, and they carry one new obligation each: a school
 * named where the ruling names one, and a machine name left MACHINE where the
 * table used to dress it up as prose.
 *
 * Three of §G3's five sentences are not built, and the absences are asserted
 * rather than described — a blocked sentence and an unnoticed one look the
 * same on screen, and only a test can tell them apart later.
 */

const SCHOOL = "University of Lagos"

/** The text of a sentence that is one, failing loudly if it is not. */
function said(action: string, institution: string | null = null): string {
  const answer = auditSentence(action, institution)

  if (answer.kind !== "said") {
    throw new Error(`${action} answered the fallback, not a sentence`)
  }

  return answer.text
}

describe("B144 §G3 · the two sentences that name the school", () => {
  it("names it, in the ruling's own words", () => {
    expect(said("TENANT_PROVISIONING_STARTED", SCHOOL)).toBe(
      `Started provisioning ${SCHOOL}`
    )
    expect(said("TENANT_PROVISIONED", SCHOOL)).toBe(
      `Finished provisioning ${SCHOOL}`
    )
  })

  /*
   * The ruling's verb is "Started provisioning", not the noun phrase
   * "Provisioning started" this used to read. Both are English; only one is
   * §G3's, and a sentence that names a school has to begin with the verb for
   * the school to land at the end of it.
   */
  it("leads with the verb, which the old noun phrase did not", () => {
    expect(said("TENANT_PROVISIONING_STARTED", SCHOOL)).toMatch(/^Started /)
    expect(said("TENANT_PROVISIONED", SCHOOL)).toMatch(/^Finished /)
  })

  /*
   * No school, no clause about one. The join is a LEFT join on
   * `target_tenant_id`, so null is reachable, and "Started provisioning" with
   * nothing after it is a fragment — the estate's rule is to withhold what
   * would be false rather than invent wording.
   */
  it("keeps the noun phrase when there is no school to name", () => {
    expect(said("TENANT_PROVISIONING_STARTED", null)).toBe(
      "Provisioning started"
    )
    expect(said("TENANT_PROVISIONED", null)).toBe("Provisioning completed")
  })

  /* A whitespace institution is no institution, not a school called " ". */
  it("reads a blank school as no school", () => {
    expect(said("TENANT_PROVISIONING_STARTED", "   ")).toBe(
      "Provisioning started"
    )
    expect(said("TENANT_PROVISIONED", "\t")).toBe("Provisioning completed")
  })

  /* A name with space around it is the name, trimmed, not a double space. */
  it("trims the name rather than printing the padding", () => {
    expect(said("TENANT_PROVISIONING_STARTED", `  ${SCHOOL}  `)).toBe(
      `Started provisioning ${SCHOOL}`
    )
  })
})

describe("B144 §G3 · the machine-name fallback", () => {
  /*
   * The raw action, for the row to set in mono. The table used to answer
   * TENANT_DATA_EXPORT → "Tenant data export", which reads like a sentence
   * somebody wrote and is in fact a string substitution.
   */
  it("hands back the machine name itself, not a readable version of it", () => {
    expect(auditSentence("TENANT_DATA_EXPORT", null)).toEqual({
      kind: "recorded",
      event: "TENANT_DATA_EXPORT",
    })
    expect(auditSentence("PLATFORM_ROLE_PERMISSIONS_UPDATED", SCHOOL)).toEqual({
      kind: "recorded",
      event: "PLATFORM_ROLE_PERMISSIONS_UPDATED",
    })
  })

  /* The underscores and the case are the point: it has to LOOK like a key. */
  it("does not humanise the name on the way through", () => {
    const answer = auditSentence("TENANT_DATA_EXPORT", null)

    expect(answer.kind).toBe("recorded")
    expect(JSON.stringify(answer)).not.toContain("Tenant data export")
  })

  it("carries §G3's word, and only the word", () => {
    expect(AUDIT_RECORDED).toBe("Recorded")
  })
})

describe("the sentences §G3 did not reach", () => {
  /*
   * MI:5240 and MI:5100 both write the acronym; the old fallback wrote "Mfa".
   * §G3 does not word this action at all.
   */
  it("writes MFA as an acronym", () => {
    expect(said("MFA_POLICY_SCAN")).toBe("MFA policy scan")
    expect(said("MFA_POLICY_SCAN")).not.toContain("Mfa")
  })

  /*
   * The count in the drawn row — "MFA policy scan — 2 admin accounts flagged
   * without MFA" — is in the row's new_values, which neither audit read
   * serves. A sentence may say less than the canvas; it may not state a
   * number nothing measured.
   */
  it("does not invent the flagged count", () => {
    expect(said("MFA_POLICY_SCAN")).not.toMatch(/\d/)
  })

  /* §G3 words three of the four provisioning events and not the failure. */
  it("leaves the failed run as it was", () => {
    expect(said("TENANT_PROVISIONING_FAILED", SCHOOL)).toBe(
      "Provisioning failed"
    )
  })

  /*
   * §G3 asks for "Invited {email} as {short}'s admin". The writer leaves the
   * address out on purpose — SafeFailure::secretsIn holds it to be one of
   * that path's three secrets — so the sentence would print a secret into the
   * fleet audit. NOT BUILT, and the absence is asserted: an @ appearing here
   * later is the leak itself.
   */
  it("prints no address for the invited admin", () => {
    const text = said("TENANT_PRIMARY_ADMIN_INVITED", SCHOOL)

    expect(text).toBe("Invited the primary admin")
    expect(text).not.toContain("@")
  })

  /*
   * §G3 asks for "Revoked the invitation to {email}". The address IS recorded
   * in the row's new_values, which no audit read selects, so the wire does
   * not carry it.
   */
  it("prints no address for the revoked invitation", () => {
    const text = said("PLATFORM_INVITE_REVOKED", SCHOOL)

    expect(text).toBe("Revoked a platform invitation")
    expect(text).not.toContain("@")
  })

  /*
   * §G3 asks for "Stored {secret label} for {short}". No key→words map exists
   * in either repo, and the row already prints the raw key after the sentence
   * ("· Setting credo_secret_key"), so a sentence naming it would say it
   * twice — in the wrong register both times.
   */
  it("prints no secret key, and leaves the entity to the row", () => {
    const text = said("TENANT_SECRET_SET", SCHOOL)

    expect(text).toBe("Stored a tenant secret")
    expect(text).not.toContain("credo")
    expect(text).not.toContain("_")
  })
})

describe("the trail stays readable as a sequence", () => {
  /*
   * A started run and a finished one must not read the same — the one failure
   * here that would mislead an operator reading the trail. Asserted with a
   * school AND without, because §G3's operand is what makes them differ now.
   */
  it("keeps the four provisioning sentences distinct, named or not", () => {
    const actions = [
      "TENANT_PROVISIONING_STARTED",
      "TENANT_PRIMARY_ADMIN_INVITED",
      "TENANT_PROVISIONED",
      "TENANT_PROVISIONING_FAILED",
    ]

    expect(new Set(actions.map((a) => said(a, SCHOOL))).size).toBe(4)
    expect(new Set(actions.map((a) => said(a, null))).size).toBe(4)
  })

  /*
   * Two schools provisioned in the same minute have to read apart, which is
   * the whole reason §G3 put the name in the sentence.
   */
  it("tells two schools' runs apart", () => {
    expect(said("TENANT_PROVISIONED", SCHOOL)).not.toBe(
      said("TENANT_PROVISIONED", "Kaduna State University")
    )
  })
})

describe("the institution audit table's ACTION line — B172 §1", () => {
  it("reads the verb in sentence case, never in capitals", () => {
    // B171 §12's worked examples, kept as the examples they are.
    expect(auditActionLine("LOGIN")).toBe("Recorded login")
    expect(auditActionLine("CREATE")).toBe("Recorded create")
    expect(auditActionLine("TENANT_DEPARTMENT_CREATED")).toBe(
      "Recorded tenant department created"
    )
  })

  it("adds the entity as a middot suffix", () => {
    // §1's own example, to the byte.
    expect(auditActionLine("CREATE", "FeeType")).toBe(
      "Recorded create · fee type"
    )
  })

  it("reads an entity type in either shape the wire sends", () => {
    /*
     * THE TWO SHAPES ARE WHY THE HUMANISER IS NOT A `replace(/_/g, " ")`.
     * Actions arrive SCREAMING_SNAKE and entity types arrive PascalCase —
     * the drawer's own fixtures carry `Setting`, `FeeContract`, `Student`.
     * §1's example turns `FeeType` into "fee type", which an underscore-only
     * rule renders "feetype".
     */
    expect(auditActionLine("CREATE", "Setting")).toBe(
      "Recorded create · setting"
    )
    expect(auditActionLine("CREATE", "FeeContract")).toBe(
      "Recorded create · fee contract"
    )
    expect(auditActionLine("CREATE", "FEE_TYPE")).toBe(
      "Recorded create · fee type"
    )
  })

  it("never shows a database id", () => {
    /*
     * §1: "No `entityId`. Database ids aren't shown to a registrar." The
     * composer takes no id at all, which is the strongest form of that —
     * there is no argument to pass one through. Asserted on the OUTPUT as
     * well, so a future signature change has to fail here.
     */
    expect(auditActionLine("CREATE", "FeeType")).not.toMatch(/\d/)
    expect(
      auditActionLine("TENANT_DEPARTMENT_CREATED", "Department")
    ).not.toMatch(/\d/)
  })

  it("drops the suffix entirely when the row names no entity", () => {
    // Not " · —": a trailing middot with nothing after it reads as a lost
    // value rather than as a row that acted on nothing in particular.
    for (const none of [null, undefined, "", "   "]) {
      expect(auditActionLine("LOGIN", none)).toBe("Recorded login")
    }
  })

  it("drops the suffix when the entity only repeats the verb (B183 §13)", () => {
    /*
     * The ruled string, to the byte: "SUPPORT_SESSION reads 'Recorded support
     * session'." Both halves humanise to the same words — the action arrives
     * SCREAMING_SNAKE and the entity PascalCase — so the suffix would render
     * "Recorded support session · support session".
     */
    expect(auditActionLine("SUPPORT_SESSION", "SupportSession")).toBe(
      "Recorded support session"
    )
  })

  it("compares the readable forms, so the wire's casing cannot decide it", () => {
    /*
     * The guard is not a string match on the raw values: `SUPPORT_SESSION` and
     * `SupportSession` share no characters in the same order. Every shape the
     * wire sends for one entity has to collapse, or the rule would fire for
     * some schools' rows and not others depending on how a call site spelled
     * the entity — and the API has both conventions (`entityType` and
     * `entity_type`) live at its audit call sites.
     */
    for (const entity of [
      "SupportSession",
      "support_session",
      "SUPPORT_SESSION",
      "  SupportSession  ",
    ]) {
      expect(auditActionLine("SUPPORT_SESSION", entity)).toBe(
        "Recorded support session"
      )
    }
  })

  it("keeps the suffix when the entity is contained in the verb but not equal", () => {
    /*
     * THE STRICT READING, PINNED. B183 §13 was lifted as equality of the
     * readable forms, not as containment, and these are the rows that
     * separate the two: 64 pairs in the API are containment-only. If someone
     * later widens the guard to `includes()`, every expectation here flips,
     * which is the point — the widening is a copy decision for Design, so it
     * must not arrive as a quiet refactor.
     */
    /*
     * THIS PAIR USED TO BE `PAYMENT_VERIFY` / `Payment`, which was the
     * docblock's own worked example of a containment-only collision. B186
     * then worded PAYMENT_VERIFY explicitly ("Verified a payment"), so the
     * ruled table intercepts it and it can no longer demonstrate the fallback
     * rule at all. Swapped for `PAYMENT_ACCEPT`, a real sibling verb in the
     * same family that B186 did not word, so the case goes on testing what it
     * was written to test instead of being deleted as "broken by the ruling".
     */
    expect(auditActionLine("PAYMENT_ACCEPT", "Payment")).toBe(
      "Recorded payment accept · payment"
    )
    expect(auditActionLine("PLATFORM_ROLE_UPDATED", "PlatformRole")).toBe(
      "Recorded platform role updated · platform role"
    )
    /*
     * And the rows containment would damage rather than tidy: the entity is
     * the only word saying WHAT was viewed or imported.
     */
    expect(auditActionLine("TENANT_ROLES_VIEWED", "Role")).toBe(
      "Recorded tenant roles viewed · role"
    )
  })

  it("keeps the suffix on a SUPPORT_SESSION variant, so a writer change reddens", () => {
    /*
     * `DEFERRED_BACKLOG.md` §1 defers the bare `SUPPORT_SESSION` writer and
     * one of its options is to emit a variant instead. A variant is a PREFIX
     * of the ruled pair, not an equality, so on the day that lands §13's rule
     * has no row in the estate left to fire on. Pinned here so the rule going
     * dead is a failing test rather than a silent no-op.
     */
    expect(
      auditActionLine("SUPPORT_SESSION_WRITE_BLOCKED", "SupportSession")
    ).toBe("Recorded support session write blocked · support session")
  })

  it("answers the em dash for an action it was given nothing for", () => {
    // The bare word "Recorded" reads as a truncated sentence.
    expect(auditActionLine(null)).toBe("Recorded —")
    expect(auditActionLine("")).toBe("Recorded —")
  })
})
describe("the ten verbs Design worded for this cell — B186 ask 10", () => {
  it("words the seven complete sentences, to the byte", () => {
    expect(auditActionLine("PAYMENT_VERIFY", "Payment")).toBe(
      "Verified a payment"
    )
    expect(auditActionLine("PAYMENT_REFUND", "Payment")).toBe(
      "Refunded a payment"
    )
    expect(auditActionLine("PAYMENT_MATCH", "Payment")).toBe(
      "Matched a payment to an invoice"
    )
    expect(auditActionLine("WAIVE", "Invoice")).toBe("Waived an invoice")
    expect(auditActionLine("CANCEL", "Invoice")).toBe("Cancelled an invoice")
    expect(auditActionLine("WAIVER_GRANTED", "FeeWaiver")).toBe(
      "Granted a fee waiver"
    )
    expect(auditActionLine("TENANT_ROLL_IMPORTED", "RollImportRun")).toBe(
      "Imported the student roll"
    )
  })

  it("appends no suffix to a complete sentence, whatever entity the row carries", () => {
    /*
     * B186: "strings with no '· {entity}' are complete, so no suffix is
     * appended. Each of those verbs carries exactly one entity type, and the
     * sentence already names it."
     *
     * ASSERTED WITH AN ENTITY THE SENTENCE DOES NOT NAME, which is the only
     * input that discriminates. Passing `Payment` to "Verified a payment"
     * would be satisfied by item 13's equality guard on its own; passing
     * something unrelated is satisfied only by the ruled wording actually
     * suppressing the suffix.
     */
    expect(auditActionLine("WAIVE", "Student")).toBe("Waived an invoice")
    expect(auditActionLine("PAYMENT_MATCH", "FeeType")).toBe(
      "Matched a payment to an invoice"
    )
    expect(auditActionLine("TENANT_ROLL_IMPORTED", "Setting")).toBe(
      "Imported the student roll"
    )
  })

  it("keeps the suffix on the three verbs that carry several entity types", () => {
    // B186's own examples: "Approved · grade", "Deactivated · user".
    expect(auditActionLine("APPROVE", "Grade")).toBe("Approved · grade")
    expect(auditActionLine("DEACTIVATE", "User")).toBe("Deactivated · user")
    expect(auditActionLine("REJECT", "Admission")).toBe("Rejected · admission")
    // PascalCase through the one humaniser, as every other cell does it.
    expect(auditActionLine("APPROVE", "FeeWaiver")).toBe(
      "Approved · fee waiver"
    )
  })

  it("drops the separator rather than dangling it when the row names no entity", () => {
    /*
     * OURS, NOT THE RULING'S. B186 words the three with the slot and says
     * nothing about a row with no entity type. Rendering the template
     * literally prints "Approved · " — a separator with nothing after it,
     * which reads as a truncated cell. The verb stands alone instead, which
     * is what the fallback already does with a blank entity.
     */
    for (const blank of [undefined, null, "", "   "]) {
      expect(auditActionLine("APPROVE", blank)).toBe("Approved")
      expect(auditActionLine("DEACTIVATE", blank)).toBe("Deactivated")
      expect(auditActionLine("REJECT", blank)).toBe("Rejected")
    }
  })

  it("leaves every other verb on the fallback, so the table swallows nothing", () => {
    /*
     * THE ASSERTION THAT BOUNDS THE TABLE. Ten verbs are worded; the other
     * 238 in the enumeration are not, and must still read "Recorded {event}".
     * Without this, a table consulted too early — or a lookup that matched a
     * prefix rather than the whole action — would silently reword rows Design
     * never ruled.
     */
    expect(auditActionLine("PAYMENT_ACCEPT", "Payment")).toBe(
      "Recorded payment accept · payment"
    )
    expect(auditActionLine("PAYMENT_INITIATE", "Payment")).toBe(
      "Recorded payment initiate · payment"
    )
    // A prefix of a ruled verb, and a ruled verb as a prefix of it: neither
    // may be caught by the lookup.
    expect(auditActionLine("WAIVER_REMOVED", "FeeWaiver")).toBe(
      "Recorded waiver removed · fee waiver"
    )
    expect(auditActionLine("CANCELLATION", "Invoice")).toBe(
      "Recorded cancellation · invoice"
    )
  })

  it("leaves item 13's equality rule exactly as it shipped", () => {
    /*
     * B186: this is "an explicit per-verb wording, not a widening of item
     * 13's equality rule, which stays as shipped". The ruled table is
     * consulted first and only for ten named verbs, so the guard below it
     * keeps the blast radius it was measured at: one colliding pair in 214.
     */
    expect(auditActionLine("SUPPORT_SESSION", "SupportSession")).toBe(
      "Recorded support session"
    )
    expect(auditActionLine("TENANT_ROLES_VIEWED", "Role")).toBe(
      "Recorded tenant roles viewed · role"
    )
  })

  it("words the two verbs no row on this surface can carry", () => {
    /*
     * `WAIVER_GRANTED` and `TENANT_ROLL_IMPORTED` are written only through
     * `PlatformAuditService::log()`, which creates a central
     * `PlatformAuditLog` row, while this cell reads
     * `DB::connection('tenant')->table('audit_logs')`. So neither can arrive
     * here today, and this case is the only thing that exercises their ruled
     * wording.
     *
     * It is a deliberate test of unreachable copy, and it is cheap: if the
     * read is ever widened to the union, the strings are already right; if
     * Design moves them to the fleet panel instead, this case is what points
     * at the two that moved. Asserted here rather than left to a reader of
     * the handoff document.
     */
    expect(auditActionLine("WAIVER_GRANTED", null)).toBe("Granted a fee waiver")
    expect(auditActionLine("TENANT_ROLL_IMPORTED", null)).toBe(
      "Imported the student roll"
    )
  })

  it("matches the whole action and is not case-insensitive about it", () => {
    // The wire writes SCREAMING_SNAKE. A lowercase or mixed-case action is
    // not one of the ruled ten and must fall through rather than be coerced.
    expect(auditActionLine("approve", "Grade")).toBe("Recorded approve · grade")
    expect(auditActionLine("Waive", "Invoice")).toBe("Recorded waive · invoice")
  })
})
