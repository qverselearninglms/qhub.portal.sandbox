import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import {
  departmentPicker,
  doneBody,
  emailPlaceholder,
  EMPTY_INVITE_FORM,
  EMAIL_TAKEN,
  INVITE_MAX_LENGTH,
  INVITE_SUBTITLE,
  INVITE_TITLE,
  inviteNotice,
  invitePayload,
  inviteReady,
  inviteRefusals,
  MAIL_FAILED_TITLE,
  mailFailedBody,
  NO_DOMAIN_RULE,
  offDomainRefusal,
  offDomainWhileTyping,
  resendNowOutcome,
  resentNotice,
  STAFF_NUMBER_TAKEN,
  workEmailLabel,
  workEmailNote,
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

  it("lifts the three refusals (IP39:1439, 1444, 1447)", () => {
    expect(codePoints(STAFF_NUMBER_TAKEN)).toEqual(
      codePoints("The staff number is already assigned to a staff profile.")
    )
    expect(codePoints(offDomainRefusal("unilag.edu.ng"))).toEqual(
      codePoints(
        "That address is not on unilag.edu.ng — personal addresses cannot hold a staff account."
      )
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

  it("lifts the D12 fallback sentence (README39:1186-1189)", () => {
    expect(codePoints(NO_DOMAIN_RULE)).toEqual(
      codePoints(
        "any address is accepted until a domain rule is set — set one in the console."
      )
    )
  })
})

describe("the work-email field reads the institution's rule (D12)", () => {
  it("names the rule in the label and the refusal", () => {
    expect(workEmailLabel("unilag.edu.ng")).toBe(
      "Work email — must be on unilag.edu.ng"
    )
    expect(workEmailLabel("UNIZIK.EDU.NG")).toBe(
      "Work email — must be on unizik.edu.ng"
    )
    expect(workEmailNote("unilag.edu.ng")).toBeNull()
  })

  it("states the fallback when the institution has set no rule", () => {
    // Never the canvas's hard-coded school: that string is seed data.
    expect(workEmailLabel(null)).toBe("Work email")
    expect(workEmailLabel("   ")).toBe("Work email")
    expect(workEmailNote(null)).toBe(NO_DOMAIN_RULE)
    expect(workEmailNote(undefined)).toBe(NO_DOMAIN_RULE)
  })

  it("puts the placeholder on the rule, and falls back to the ruled one", () => {
    expect(emailPlaceholder("unilag.edu.ng")).toBe("a.bello@unilag.edu.ng")
    expect(emailPlaceholder(null)).toBe(STAFF_EMAIL_PLACEHOLDER_FALLBACK)
  })
})

describe("offDomainWhileTyping", () => {
  it("complains only once there is a domain to complain about", () => {
    expect(offDomainWhileTyping("a.bello", "unilag.edu.ng")).toBeNull()
    expect(offDomainWhileTyping("a.bello@", "unilag.edu.ng")).toBeNull()
    expect(offDomainWhileTyping("@unilag.edu.ng", "unilag.edu.ng")).toBeNull()
    // An "@" with nothing before it is not yet an address to refuse, whatever
    // follows it — the canvas's check is `indexOf("@") > 0`.
    expect(offDomainWhileTyping("@gmail.com", "unilag.edu.ng")).toBeNull()
  })

  it("refuses a personal address with the drawn sentence", () => {
    expect(offDomainWhileTyping("a.bello@gmail.com", "unilag.edu.ng")).toBe(
      offDomainRefusal("unilag.edu.ng")
    )
  })

  it("accepts the rule case-insensitively, and refuses a subdomain", () => {
    // Exactly the API's comparison (StaffEmailRule): case-insensitive, exact
    // on the domain part, no subdomains — so the modal and the boundary agree.
    expect(
      offDomainWhileTyping("A.Bello@UNILAG.EDU.NG", "unilag.edu.ng")
    ).toBeNull()
    expect(
      offDomainWhileTyping("a.bello@staff.unilag.edu.ng", "unilag.edu.ng")
    ).toBe(offDomainRefusal("unilag.edu.ng"))
  })

  it("runs no check at all when no rule is set (D12 FALLBACK)", () => {
    expect(offDomainWhileTyping("a.bello@gmail.com", null)).toBeNull()
    expect(offDomainWhileTyping("a.bello@gmail.com", "")).toBeNull()
  })
})

const filled: InviteForm = {
  fullName: "Dr. Amina Bello",
  staffNumber: "UL/AC/1187",
  designation: "Senior Lecturer",
  email: "a.bello@unilag.edu.ng",
  departmentId: 4,
}

describe("inviteReady", () => {
  it("needs every drawn field", () => {
    expect(inviteReady(filled, "unilag.edu.ng")).toBe(true)
    expect(inviteReady(EMPTY_INVITE_FORM, "unilag.edu.ng")).toBe(false)

    for (const patch of [
      { fullName: "  " },
      { staffNumber: "" },
      { designation: " " },
      { departmentId: null },
    ] as Partial<InviteForm>[]) {
      expect(inviteReady({ ...filled, ...patch }, "unilag.edu.ng")).toBe(false)
    }
  })

  it("holds the button until the address is on the rule", () => {
    expect(
      inviteReady({ ...filled, email: "a.bello@gmail.com" }, "unilag.edu.ng")
    ).toBe(false)
    expect(
      inviteReady(
        { ...filled, email: "A.BELLO@UNILAG.EDU.NG" },
        "unilag.edu.ng"
      )
    ).toBe(true)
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
    })

    const at = (n: number) => "x".repeat(n)

    expect(inviteReady({ ...filled, staffNumber: at(30) }, null)).toBe(true)
    expect(inviteReady({ ...filled, staffNumber: at(31) }, null)).toBe(false)
    expect(inviteReady({ ...filled, fullName: at(200) }, null)).toBe(true)
    expect(inviteReady({ ...filled, fullName: at(201) }, null)).toBe(false)
    expect(inviteReady({ ...filled, designation: at(100) }, null)).toBe(true)
    expect(inviteReady({ ...filled, designation: at(101) }, null)).toBe(false)

    const address = (n: number) =>
      `${"a".repeat(n - "@unilag.edu.ng".length)}@unilag.edu.ng`
    expect(
      inviteReady({ ...filled, email: address(200) }, "unilag.edu.ng")
    ).toBe(true)
    expect(
      inviteReady({ ...filled, email: address(201) }, "unilag.edu.ng")
    ).toBe(false)
    // Measured as sent: the payload is trimmed, and so is the check.
    expect(inviteReady({ ...filled, staffNumber: `  ${at(30)}  ` }, null)).toBe(
      true
    )
  })

  it("accepts any address when no rule is set, but still wants an address", () => {
    expect(inviteReady({ ...filled, email: "a.bello@gmail.com" }, null)).toBe(
      true
    )
    expect(inviteReady({ ...filled, email: "a.bello" }, null)).toBe(false)
  })

  it("trims what it sends", () => {
    expect(
      invitePayload({
        fullName: "  Dr. Amina Bello ",
        staffNumber: " UL/AC/1187 ",
        designation: " Senior Lecturer ",
        email: " a.bello@unilag.edu.ng ",
        departmentId: 4,
      })
    ).toEqual({
      fullName: "Dr. Amina Bello",
      staffNumber: "UL/AC/1187",
      designation: "Senior Lecturer",
      email: "a.bello@unilag.edu.ng",
      departmentId: 4,
    })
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

  it("repaints the off-domain refusal from the canvas's own halves", () => {
    // The API interpolates the institution's rule into the same sentence
    // (StaffEmailRule::OFF_DOMAIN); the modal shows its lifted copy of it with
    // the rule the API named.
    expect(
      inviteRefusals(refused({ email: [offDomainRefusal("unizik.edu.ng")] }))
        .email
    ).toBe(offDomainRefusal("unizik.edu.ng"))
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

  it("puts the API's length limits on the four typed inputs", () => {
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.fullName\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.staffNumber\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.designation\}/)
    expect(modal).toMatch(/maxLength=\{INVITE_MAX_LENGTH\.email\}/)
  })
})
