import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import {
  departmentPicker,
  doneBody,
  emailPlaceholder,
  EMAIL_LABEL,
  EMPTY_INVITE_FORM,
  EMAIL_TAKEN,
  FIRST_NAME_LABEL,
  FIRST_NAME_PLACEHOLDER,
  INVITE_MAX_LENGTH,
  INVITE_SUBTITLE,
  INVITE_TITLE,
  inviteNotice,
  invitePayload,
  inviteReady,
  inviteRefusals,
  LAST_NAME_LABEL,
  LAST_NAME_PLACEHOLDER,
  MAIL_FAILED_TITLE,
  mailFailedBody,
  nameHalves,
  resendNowOutcome,
  resentNotice,
  splitTypedName,
  STAFF_NUMBER_TAKEN,
  type InviteForm,
} from "@/modules/portal/data/inviteLecturer"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

/**
 * Every sentence below was extracted from the bundle 39 handoff by script
 * (scratchpad/p4invitemodal/extract.py) and is compared here code point for
 * code point — em dash U+2014, ellipsis U+2026 and the curly quotes U+201C /
 * U+201D included, none of which survive a retype.
 */
describe("the drawn copy", () => {
  it("lifts the modal's title and sub-line (IP39:1424-1425)", () => {
    expect(codePoints(INVITE_TITLE)).toEqual(codePoints("Invite a lecturer"))
    expect(codePoints(INVITE_SUBTITLE)).toEqual(
      codePoints(
        "They set their own password from the invitation link — you never see or send one."
      )
    )
  })

  /**
   * TWO, NOT THREE — IP39:1444 WENT WITH D12 (2026-12-03).
   *
   * The third was "That address is not on %s — personal addresses cannot hold
   * a staff account.", pinned here code point for code point against the
   * API's own `StaffEmailRule::OFF_DOMAIN`. The product owner withdrew the
   * ruling: a staff address "must not be custom mail". Both the sentence and
   * the comparison are deleted on both sides, and the absence is asserted
   * below rather than left to a reader to notice.
   */
  it("lifts the two refusals (IP39:1439, 1447)", () => {
    expect(codePoints(STAFF_NUMBER_TAKEN)).toEqual(
      codePoints("The staff number is already assigned to a staff profile.")
    )
    expect(codePoints(EMAIL_TAKEN)).toEqual(
      codePoints(
        "That address already has an account — invite a different address, or manage the existing account from this list."
      )
    )
  })

  it("lifts both done cards (IP39:1465-1466, 1479, 2969)", () => {
    expect(codePoints(MAIL_FAILED_TITLE)).toEqual(
      codePoints("Account created — the email failed")
    )
    expect(codePoints(doneBody("a.bello@unilag.edu.ng"))).toEqual(
      codePoints(
        "Sent to a.bello@unilag.edu.ng. They appear as INVITED until they set a password; the invitation expires in 7 days."
      )
    )
    expect(codePoints(mailFailedBody("a.bello@unilag.edu.ng"))).toEqual(
      codePoints(
        "a.bello@unilag.edu.ng holds an INVITED account, but the invitation email could not be sent. Nothing is lost — resend from their row, or they can use “Set your password” on the sign-in page themselves."
      )
    )
  })

  it("lifts the three bell lines (IP39:2966, 2941)", () => {
    expect(codePoints(inviteNotice("a.bello@unilag.edu.ng", true))).toEqual(
      codePoints("Invitation sent to a.bello@unilag.edu.ng — expires in 7 days")
    )
    expect(codePoints(inviteNotice("a.bello@unilag.edu.ng", false))).toEqual(
      codePoints(
        "Account created for a.bello@unilag.edu.ng — the invitation email FAILED to send; resend from their row"
      )
    )
    expect(codePoints(resentNotice("a.bello@unilag.edu.ng"))).toEqual(
      codePoints(
        "Invitation resent to a.bello@unilag.edu.ng — expires in 7 days"
      )
    )
  })

  /*
   * AND NO FALLBACK SENTENCE ANY MORE. `NO_DOMAIN_RULE` carried
   * README39:1186-1189, "any address is accepted until a domain rule is set —
   * set one in the console." It was the note under the label for a school that
   * had set no rule; with the rule no longer constraining anything, EVERY
   * school is that case and the note would be on every invite, telling the
   * registrar to go and set a rule that does nothing.
   */
})

describe("the work-email field after D12's reversal", () => {
  /**
   * The label is the one the canvas drew for a school with no rule, and it is
   * now the only label. `workEmailLabel(domain)` composed "Work email — must
   * be on unilag.edu.ng" from it; a promise that an off-domain address will be
   * turned away is a promise the API no longer keeps, and a label that makes
   * it is worse than no hint at all.
   *
   * A CONSTANT AND NOT A FUNCTION, deliberately: there is nothing left to
   * compose, so a caller cannot reintroduce the clause by passing a domain.
   */
  it("names no rule in the label", () => {
    expect(codePoints(EMAIL_LABEL)).toEqual(codePoints("Work email"))
    expect(EMAIL_LABEL).not.toContain("must be on")
  })

  /**
   * AND THE DOMAIN SURVIVES AS THE PLACEHOLDER — which is exactly what the
   * product owner left it as: the setting "stays but is only a hint in the
   * invite box". IP39:1442 draws `a.bello@unilag.edu.ng`; the local part is
   * drawn and the domain is the institution's own.
   */
  it("puts the placeholder on the rule, and falls back to the ruled one", () => {
    expect(emailPlaceholder("unilag.edu.ng")).toBe("a.bello@unilag.edu.ng")
    expect(emailPlaceholder("UNIZIK.EDU.NG")).toBe("a.bello@unizik.edu.ng")
    expect(emailPlaceholder(null)).toBe(STAFF_EMAIL_PLACEHOLDER_FALLBACK)
    expect(emailPlaceholder("   ")).toBe(STAFF_EMAIL_PLACEHOLDER_FALLBACK)
  })
})

/*
 * AND NO `offDomainWhileTyping` DESCRIBE. It covered the modal's inline
 * while-typing refusal — "complains only once there is a domain to complain
 * about", the case-insensitive match, the refused subdomain, the no-rule
 * fallback. All four are moot: there is no inline domain check to run, and
 * `offDomainWhileTyping` is deleted rather than left returning null, so a
 * surface that still called it would not typecheck.
 */

const filled: InviteForm = {
  fullName: "Dr. Amina Bello",
  firstName: null,
  lastName: null,
  staffNumber: "UL/AC/1187",
  designation: "Senior Lecturer",
  email: "a.bello@unilag.edu.ng",
  departmentId: 4,
}

describe("inviteReady", () => {
  it("needs every drawn field", () => {
    expect(inviteReady(filled)).toBe(true)
    expect(inviteReady(EMPTY_INVITE_FORM)).toBe(false)

    for (const patch of [
      { fullName: "  " },
      { staffNumber: "" },
      { designation: " " },
      { departmentId: null },
    ] as Partial<InviteForm>[]) {
      expect(inviteReady({ ...filled, ...patch })).toBe(false)
    }
  })

  /**
   * THE REGRESSION THIS TEST EXISTS TO CATCH, now inverted.
   *
   * It used to assert the opposite — that a gmail address left "Send
   * invitation" DEAD. That was the third and least visible of D12's three
   * enforcement points: not a refusal a registrar could read, just a button
   * that would not light. With the ruling withdrawn, a personal address must
   * reach the API.
   */
  it("lights the button for a personal address now that D12 is withdrawn", () => {
    expect(inviteReady({ ...filled, email: "a.bello@gmail.com" })).toBe(true)
    expect(inviteReady({ ...filled, email: "a.bello@yahoo.co.uk" })).toBe(true)
    expect(
      inviteReady({ ...filled, email: "a.bello@staff.unilag.edu.ng" })
    ).toBe(true)
    expect(inviteReady({ ...filled, email: "A.BELLO@UNILAG.EDU.NG" })).toBe(
      true
    )
  })

  /**
   * InviteLecturerRequest::rules at API ab3bc0d3: fullName max:200, email
   * max:200, staffNumber max:30, designation max:100. A refusal of any of them
   * has no drawn sentence, so the modal never sends one it would have to meet
   * with silence.
   */
  it("holds the API's length limits, so no length refusal can be sent", () => {
    expect(INVITE_MAX_LENGTH).toEqual({
      fullName: 200,
      email: 200,
      staffNumber: 30,
      designation: 100,
      firstName: 100,
      lastName: 100,
    })

    const at = (n: number) => "x".repeat(n)

    expect(inviteReady({ ...filled, staffNumber: at(30) })).toBe(true)
    expect(inviteReady({ ...filled, staffNumber: at(31) })).toBe(false)
    // Measured over the halves too, now that they are sent (ruling 42): the
    // longest name that fits is one whose two halves each fit max:100.
    expect(inviteReady({ ...filled, fullName: `${at(99)} ${at(100)}` })).toBe(
      true
    )
    expect(inviteReady({ ...filled, fullName: `${at(100)} ${at(100)}` })).toBe(
      false
    )
    expect(inviteReady({ ...filled, designation: at(100) })).toBe(true)
    expect(inviteReady({ ...filled, designation: at(101) })).toBe(false)

    const address = (n: number) =>
      `${"a".repeat(n - "@unilag.edu.ng".length)}@unilag.edu.ng`
    expect(inviteReady({ ...filled, email: address(200) })).toBe(true)
    expect(inviteReady({ ...filled, email: address(201) })).toBe(false)
    // Measured as sent: the payload is trimmed, and so is the check.
    expect(inviteReady({ ...filled, staffNumber: `  ${at(30)}  ` })).toBe(true)
  })

  it("accepts any address, but still wants an address", () => {
    expect(inviteReady({ ...filled, email: "a.bello@gmail.com" })).toBe(true)
    expect(inviteReady({ ...filled, email: "a.bello" })).toBe(false)
  })

  it("trims what it sends", () => {
    expect(
      invitePayload({
        fullName: "  Dr. Amina Bello ",
        firstName: "  Dr. Amina ",
        lastName: " Bello  ",
        staffNumber: " UL/AC/1187 ",
        designation: " Senior Lecturer ",
        email: " a.bello@unilag.edu.ng ",
        departmentId: 4,
      })
    ).toEqual({
      fullName: "Dr. Amina Bello",
      firstName: "Dr. Amina",
      lastName: "Bello",
      staffNumber: "UL/AC/1187",
      designation: "Senior Lecturer",
      email: "a.bello@unilag.edu.ng",
      departmentId: 4,
    })
  })
})

/**
 * Bundle 67 ruling 42 (README45:1561), closing D-27/Q10: "name splits into
 * First/Last, both editable".
 *
 * THE RULE IS THE BACKEND'S, to the character: UserModuleService::splitName
 * collapses the whitespace and takes THE LAST space, and a name with no space
 * at all is a last name. The modal runs it so that the halves it shows are the
 * halves that would have been stored, and sends both so the API's documented
 * override ("an explicit firstName/lastName overrides its half") takes the
 * edited one.
 */
describe("the editable First/Last split (ruling 42)", () => {
  it("splits on the LAST space, exactly as splitName does", () => {
    // The drawn placeholder, and the case splitName's own comment names: a
    // title belongs with the given name.
    expect(splitTypedName("Dr. Amina Bello")).toEqual({
      firstName: "Dr. Amina",
      lastName: "Bello",
    })
    // Two given names are both kept; the last word is the surname.
    expect(splitTypedName("Ada Nwosu Okafor")).toEqual({
      firstName: "Ada Nwosu",
      lastName: "Okafor",
    })
    // A mononym is somebody's whole name, not their first.
    expect(splitTypedName("Ada")).toEqual({ firstName: "", lastName: "Ada" })
    expect(splitTypedName("")).toEqual({ firstName: "", lastName: "" })
    // Collapsed and trimmed first, as preg_replace('/\s+/u', ' ') then trim().
    expect(splitTypedName("  Ada   Nwosu\tOkafor  ")).toEqual({
      firstName: "Ada Nwosu",
      lastName: "Okafor",
    })
  })

  it("prefills both halves from the typed name", () => {
    expect(nameHalves({ ...filled, fullName: "Ada Nwosu Okafor" })).toEqual({
      firstName: "Ada Nwosu",
      lastName: "Okafor",
    })

    // Still tracking: retyping the name moves both halves with it.
    expect(nameHalves({ ...filled, fullName: "Amina Bello" })).toEqual({
      firstName: "Amina",
      lastName: "Bello",
    })
  })

  it("keeps a hand-edited half, and leaves the other one tracking", () => {
    // The split the rule gets wrong: the surname is the middle word.
    const edited: InviteForm = {
      ...filled,
      fullName: "Ngozi Okonkwo Eze",
      lastName: "Okonkwo",
    }

    expect(nameHalves(edited)).toEqual({
      firstName: "Ngozi Okonkwo",
      lastName: "Okonkwo",
    })
    // A pinned half stays pinned for as long as it is pinned: `nameHalves`
    // resolves, it does not un-pin. What un-pins it is the typed name being
    // retyped, and the modal does that at the source — its Full name onChange
    // takes both halves back to null (pinned below, over the component).
    expect(nameHalves({ ...edited, fullName: "Ngozi O. Eze" })).toEqual({
      firstName: "Ngozi O.",
      lastName: "Okonkwo",
    })
    // Once un-pinned, the halves track the retyped name again — so retyping
    // it for a different person cannot send the first person's surname.
    expect(
      nameHalves({
        ...edited,
        fullName: "Chidi Ade",
        firstName: null,
        lastName: null,
      })
    ).toEqual({ firstName: "Chidi", lastName: "Ade" })
    expect(
      invitePayload({
        ...edited,
        fullName: "Chidi Ade",
        firstName: null,
        lastName: null,
      })
    ).toMatchObject({ firstName: "Chidi", lastName: "Ade" })
    // An emptied half is emptied, not re-derived (the API then falls back to
    // its own split for it).
    expect(nameHalves({ ...filled, firstName: "" })).toEqual({
      firstName: "",
      lastName: "Bello",
    })
  })

  it("sends both halves with the typed name", () => {
    expect(invitePayload({ ...filled, fullName: "Ada Nwosu Okafor" })).toEqual({
      fullName: "Ada Nwosu Okafor",
      firstName: "Ada Nwosu",
      lastName: "Okafor",
      staffNumber: "UL/AC/1187",
      designation: "Senior Lecturer",
      email: "a.bello@unilag.edu.ng",
      departmentId: 4,
    })
  })

  it("sends a hand-edited half as the edited half", () => {
    const sent = invitePayload({
      ...filled,
      fullName: "Ngozi Okonkwo Eze",
      firstName: "Ngozi",
      lastName: "Okonkwo",
    })

    expect(sent.firstName).toBe("Ngozi")
    expect(sent.lastName).toBe("Okonkwo")
    // The typed name still goes: the halves are overrides of the API's split
    // of it, not a replacement for it.
    expect(sent.fullName).toBe("Ngozi Okonkwo Eze")
  })

  it("sends a mononym as the last name only", () => {
    const sent = invitePayload({ ...filled, fullName: "Ada" })

    expect(sent.lastName).toBe("Ada")
    expect(sent.firstName).toBe("")
    expect(sent.fullName).toBe("Ada")
  })

  it("holds the API's limit on each half, prefill included", () => {
    const at = (n: number) => "x".repeat(n)

    expect(inviteReady({ ...filled, firstName: at(100) })).toBe(true)
    expect(inviteReady({ ...filled, firstName: at(101) })).toBe(false)
    expect(inviteReady({ ...filled, lastName: at(100) })).toBe(true)
    expect(inviteReady({ ...filled, lastName: at(101) })).toBe(false)
    // A single token the API would take as a 200-character LAST name: under
    // max:100 it cannot be sent, and `maxLength` on the half-input cannot stop
    // one the split put there.
    expect(inviteReady({ ...filled, fullName: at(200) })).toBe(false)
    expect(inviteReady({ ...filled, fullName: `${at(99)} ${at(100)}` })).toBe(
      true
    )
  })

  /**
   * COPY: ruling 42 names the halves and no labels, and b45 draws no field for
   * them. These two are a REUSE of this surface's own shipped field-label
   * pattern — the sentence-case noun phrase "Full name" is already written in
   * — and the placeholders are the two halves of the drawn "Dr. Amina Bello"
   * (IP39:1427) under this very split.
   */
  it("labels the halves in this surface's own shipped pattern", () => {
    expect(FIRST_NAME_LABEL).toBe("First name")
    expect(LAST_NAME_LABEL).toBe("Last name")
    expect(FIRST_NAME_PLACEHOLDER).toBe("Dr. Amina")
    expect(LAST_NAME_PLACEHOLDER).toBe("Bello")
    expect(`${FIRST_NAME_PLACEHOLDER} ${LAST_NAME_PLACEHOLDER}`).toBe(
      "Dr. Amina Bello"
    )
  })

  it("starts with both halves tracking the typed name", () => {
    expect(EMPTY_INVITE_FORM.firstName).toBeNull()
    expect(EMPTY_INVITE_FORM.lastName).toBeNull()
  })
})

describe("departmentPicker", () => {
  const list = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Dept ${i + 1}` }))

  it("hides the search until the real list is longer than eight (Q10)", () => {
    expect(departmentPicker(list(8), "").searchable).toBe(false)
    expect(departmentPicker(list(9), "").searchable).toBe(true)
  })

  it("shows at most eight chips", () => {
    expect(departmentPicker(list(12), "").shown).toHaveLength(8)
    expect(departmentPicker(list(12), "").shown[0]?.id).toBe(1)
  })

  it("searches case-insensitively on any part of the name", () => {
    const all = [
      { id: 1, name: "Computer Sciences" },
      { id: 2, name: "Mass Communication" },
      { id: 3, name: "Law" },
    ]

    expect(departmentPicker(all, "com").shown.map((d) => d.id)).toEqual([1, 2])
    expect(departmentPicker(all, "  LAW ").shown.map((d) => d.id)).toEqual([3])
    expect(departmentPicker(all, "zoology").shown).toEqual([])
  })
})

/** A Laravel validation failure, as the API answers the invite modal. */
const refused = (errors: Record<string, string[]>) => ({
  status: 422,
  data: { message: "The given data was invalid.", errors },
})

describe("inviteRefusals", () => {
  it("puts the taken staff number under its own field (IP39:1439)", () => {
    expect(
      inviteRefusals(refused({ staffNumber: [STAFF_NUMBER_TAKEN] }))
    ).toEqual({ staffNumber: STAFF_NUMBER_TAKEN, email: null })
  })

  it("puts the taken address under the email field (IP39:1447)", () => {
    expect(inviteRefusals(refused({ email: [EMAIL_TAKEN] }))).toEqual({
      staffNumber: null,
      email: EMAIL_TAKEN,
    })
  })

  /**
   * A STALE OFF-DOMAIN SENTENCE NOW PAINTS NOTHING, and that is the safe
   * failure.
   *
   * This test used to assert the opposite: the modal repainted the API's
   * interpolated `StaffEmailRule::OFF_DOMAIN` from its own lifted halves. Both
   * sides deleted the sentence on 2026-12-03, but a console running against an
   * API that has not been deployed yet would still receive it. It falls to
   * `drawnEmailRefusal`'s default — no line in the drawn slot — because the
   * only email sentence the modal lifts is now EMAIL_TAKEN.
   *
   * The field-level line is silent and the modal's generic 422 handling is
   * what the registrar sees. That is the same treatment every undrawn refusal
   * gets (the test below), and it is the right way round: a sentence the
   * product owner withdrew must not be repainted from a client-side copy of
   * it.
   */
  it("paints nothing for the withdrawn off-domain sentence", () => {
    const withdrawn =
      "That address is not on unizik.edu.ng — personal addresses cannot hold a staff account."

    expect(inviteRefusals(refused({ email: [withdrawn] }))).toEqual({
      staffNumber: null,
      email: null,
    })
  })

  /**
   * Error paths never render a raw API message. A refusal nothing draws —
   * Laravel's own sentence for an address its `email` rule refuses, a length
   * limit, a deleted department — gets no line in a drawn slot (design gap).
   */
  it("paints nothing for a field sentence it did not lift", () => {
    expect(
      inviteRefusals(
        refused({ email: ["The email field must be a valid email address."] })
      )
    ).toEqual({ staffNumber: null, email: null })
    expect(
      inviteRefusals(
        refused({
          staffNumber: [
            "The staff number field must not be greater than 30 characters.",
          ],
        })
      )
    ).toEqual({ staffNumber: null, email: null })
    expect(
      inviteRefusals(
        refused({
          fullName: ["The full name field is required."],
          departmentId: ["The selected department id is invalid."],
        })
      )
    ).toEqual({ staffNumber: null, email: null })
  })

  it("paints nothing for a sentence that only resembles a drawn one", () => {
    expect(
      inviteRefusals(
        refused({ staffNumber: [`${STAFF_NUMBER_TAKEN} (lecturers)`] })
      ).staffNumber
    ).toBeNull()
    expect(
      inviteRefusals(refused({ email: [`${EMAIL_TAKEN} `] })).email
    ).toBeNull()
  })

  it("carries both refusals at once", () => {
    expect(
      inviteRefusals(
        refused({
          staffNumber: [STAFF_NUMBER_TAKEN],
          email: [EMAIL_TAKEN],
        })
      )
    ).toEqual({ staffNumber: STAFF_NUMBER_TAKEN, email: EMAIL_TAKEN })
  })

  it("composes nothing for Q10's not-permitted 403, which is undrawn", () => {
    expect(
      inviteRefusals({
        status: 403,
        data: { message: "You are not allowed to perform this action." },
      })
    ).toEqual({ staffNumber: null, email: null })
  })

  it("reads field lines from a 422 and from nothing else", () => {
    // The three drawn refusals are the only thing that arrives as a field
    // error. A 409 (INVITATION_NOT_PENDING) or a proxy that shapes its own
    // body like a validation failure must not put a line under a field the
    // invite boundary never refused.
    expect(
      inviteRefusals({
        status: 409,
        data: {
          message: "This account has already been set up.",
          error: { code: "INVITATION_NOT_PENDING" },
          errors: { email: [EMAIL_TAKEN] },
        },
      })
    ).toEqual({ staffNumber: null, email: null })
  })

  it("composes nothing for a failure that named no field", () => {
    expect(inviteRefusals({ status: 500, data: {} })).toEqual({
      staffNumber: null,
      email: null,
    })
    expect(inviteRefusals(new Error("Network Error"))).toEqual({
      staffNumber: null,
      email: null,
    })
    expect(inviteRefusals(refused({ departmentId: [] }))).toEqual({
      staffNumber: null,
      email: null,
    })
  })
})

describe("Resend now on the mail-failed card (IP39:2940-2941)", () => {
  it("brings up the drawn done card and bells IP39:2941 when the email went", () => {
    expect(resendNowOutcome("a.bello@unilag.edu.ng", true)).toEqual({
      invitationSent: true,
      notice: resentNotice("a.bello@unilag.edu.ng"),
    })
  })

  /**
   * The button somebody presses exactly when mail is broken. A 200 with
   * invitationSent:false must not be reported as a sent invitation.
   */
  it("stays on the mail-failed card, with no bell line, when it did not", () => {
    expect(resendNowOutcome("a.bello@unilag.edu.ng", false)).toEqual({
      invitationSent: false,
      notice: null,
    })
  })
})

/**
 * The modal is JSX, which this suite cannot render (vitest.config.ts is pure
 * logic). What it can pin is that the component still reaches for the pieces
 * above and has not gone back to what they replaced. Scanned as source,
 * comments stripped.
 */
const SRC = path.resolve(process.cwd(), "src")

function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the modal, as the component wires it", () => {
  const modal = code("modules/portal/components/InviteLecturer.tsx")
  const resendBlock = modal.slice(
    modal.indexOf("const resend = useMutation({"),
    modal.indexOf("const edit = ")
  )

  it("keeps the modal open after Resend now, on the card the API's answer picks", () => {
    expect(resendBlock).toMatch(
      /resendNowOutcome\(res\.data\.user\.email, res\.invitationSent\)/
    )
    expect(resendBlock).toMatch(/invitationSent: outcome\.invitationSent,/)
    expect(resendBlock).not.toMatch(/onClose\(\)/)
  })

  it("bells only the line the outcome carries", () => {
    expect(resendBlock).toMatch(
      /if \(outcome\.notice !== null\) onNotice\?\.\(outcome\.notice\)/
    )
    expect(resendBlock).not.toMatch(/resentNotice\(/)
  })

  it("draws Resend now as IP39:1469 does, with no invented pending colours", () => {
    const button = modal.slice(
      modal.indexOf("disabled={resend.isPending}"),
      modal.indexOf("{RESEND_NOW}")
    )

    expect(button).toMatch(/background: "var\(--accent\)",/)
    expect(button).toMatch(/color: "#fff",/)
    expect(button).not.toMatch(/resend\.isPending \?/)
    expect(button).not.toMatch(/line-strong|txt4/)
  })

  it("puts the API's length limits on every typed input", () => {
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.fullName\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.firstName\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.lastName\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.staffNumber\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.designation\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.email\}/)
  })

  /**
   * Bundle 67 ruling 42: the name splits into First/Last, BOTH EDITABLE. Each
   * half shows what `nameHalves` resolved and writes straight back into its own
   * half of the form, so a hand-edited half is not re-derived under the admin.
   */
  it("draws both halves of the name as editable inputs (ruling 42)", () => {
    const grid = modal.slice(
      modal.indexOf("{FIRST_NAME_LABEL}"),
      modal.indexOf("{STAFF_NUMBER_LABEL}")
    )

    expect(grid).toMatch(/value=\{halves\.firstName\}/)
    expect(grid).toMatch(
      /onChange=\{\(e\) => edit\(\{ firstName: e\.target\.value \}\)\}/
    )
    expect(grid).toMatch(/value=\{halves\.lastName\}/)
    expect(grid).toMatch(
      /onChange=\{\(e\) => edit\(\{ lastName: e\.target\.value \}\)\}/
    )
    expect(grid).toMatch(/\{LAST_NAME_LABEL\}/)
    // The side-by-side shape this modal already draws, not a new one.
    expect(grid).toMatch(/gridTemplateColumns: "1fr 1fr"/)
    expect(modal).toMatch(/const halves = nameHalves\(form\)/)
  })

  /**
   * A half that has been hand-edited is an OVERRIDE the API stores as-is, so a
   * half left pinned across a retyped name is the wrong surname stored under
   * the right first name, silently. Retyping the name takes both halves back
   * to tracking it; the correction is re-applied afterwards.
   */
  it("takes both halves back to tracking when the name is retyped", () => {
    const typed = modal.slice(
      modal.indexOf("{FULL_NAME_LABEL}"),
      modal.indexOf("{FIRST_NAME_LABEL}")
    )

    expect(typed).toMatch(
      /edit\(\{\s*fullName: e\.target\.value,\s*firstName: null,\s*lastName: null,?\s*\}\)/
    )
    // Not the patch that left a pinned half behind.
    expect(typed).not.toMatch(/edit\(\{ fullName: e\.target\.value \}\)/)
  })
})
