import { beforeEach, describe, expect, it, vi } from "vitest"

const { post } = vi.hoisted(() => ({ post: vi.fn() }))

// backendAuth registers its refresh handler on the client when it loads.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { post, setRefreshHandler: vi.fn() },
}))

import {
  checkSetPasswordToken,
  resetPasswordWithToken,
} from "@/lib/auth/backendAuth"
import { PENDING_LABELS } from "@/lib/auth/recovery"
import {
  afterSubmit,
  badCopy,
  CHECK_FAILED_COPY,
  freshLinkPath,
  fromCheck,
  fromCheckFailure,
  initialPage,
  initialState,
  INVITE_TITLE,
  inviteSubLine,
  legacyResetTarget,
  PASSWORD_ERRORS,
  SET_PASSWORD_COPY,
  setButtonLabel,
  setPasswordPage,
  signInPath,
  staffSubLine,
  studentSubLine,
  validCardCopy,
  validateNewPassword,
} from "@/lib/auth/setPassword"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

describe("initialState", () => {
  // Q6: a missing token is INVALID, and the page asks the API nothing.
  it("is INVALID, never CHECKING, with no token or a blank one", () => {
    for (const token of [null, undefined, "", "  "]) {
      expect(initialState(token)).toEqual({
        state: "INVALID",
        audience: null,
        purpose: null,
      })
    }
  })

  it("waits for the check when there is a token", () => {
    expect(initialState("0b7e3c1a")).toEqual({
      state: "CHECKING",
      audience: null,
      purpose: null,
    })
  })
})

describe("fromCheck", () => {
  it("keeps each state and its audience", () => {
    expect(
      fromCheck({ state: "VALID", audience: "STUDENT", purpose: "RESET" })
    ).toEqual({ state: "VALID", audience: "STUDENT", purpose: "RESET" })
    expect(
      fromCheck({ state: "EXPIRED", audience: "STAFF", purpose: "RESET" })
    ).toEqual({ state: "EXPIRED", audience: "STAFF", purpose: "RESET" })
    expect(
      fromCheck({ state: "USED", audience: "STUDENT", purpose: "RESET" })
    ).toEqual({ state: "USED", audience: "STUDENT", purpose: "RESET" })
    expect(
      fromCheck({ state: "INVALID", audience: null, purpose: null })
    ).toEqual({ state: "INVALID", audience: null, purpose: null })
  })

  it("reads an answer that is not a state as a check that failed", () => {
    expect(fromCheck({ state: "LOCKED" } as never)).toEqual(fromCheckFailure())
    expect(fromCheck(undefined as never)).toEqual(fromCheckFailure())
  })

  it("drops an audience it does not know", () => {
    expect(
      fromCheck({ state: "VALID", audience: "ADMIN", purpose: null } as never)
    ).toEqual({ state: "VALID", audience: null, purpose: null })
  })

  // Phase 4's API is the first that can answer INVITE. Without this the page
  // has nothing to paint the invitation card from.
  it("carries the invitation purpose, in every state it can arrive in", () => {
    expect(
      fromCheck({ state: "VALID", audience: "STAFF", purpose: "INVITE" })
    ).toEqual({ state: "VALID", audience: "STAFF", purpose: "INVITE" })
    // A spent invitation and a revoked one (which the API renders EXPIRED,
    // bundle 60 REVOKED) still say what the link was.
    expect(
      fromCheck({ state: "USED", audience: "STAFF", purpose: "INVITE" }).purpose
    ).toBe("INVITE")
    expect(
      fromCheck({ state: "EXPIRED", audience: "STAFF", purpose: "INVITE" })
        .purpose
    ).toBe("INVITE")
  })

  // The safe direction: anything the check does not say is exactly is read as
  // "not an invitation", which paints the card this page shipped before the
  // API could say INVITE at all.
  it("drops a purpose it does not know, which leaves the reset card", () => {
    for (const purpose of ["ACTIVATION", "invite", "", 1, {}, undefined]) {
      expect(
        fromCheck({ state: "VALID", audience: "STAFF", purpose } as never)
          .purpose
      ).toBeNull()
    }
  })
})

describe("fromCheckFailure", () => {
  // Bundle 62 ruling 6a: a check that could not be made is its own state,
  // never the form.
  it("is the can't-check state, with no audience, never VALID", () => {
    expect(fromCheckFailure()).toEqual({
      state: "CHECK_FAILED",
      audience: null,
      purpose: null,
    })
  })
})

describe("CHECK_FAILED_COPY", () => {
  // Code points extracted from README38:1332-1334 (bundle 62 ruling 6a) by
  // script, the wraps collapsed to one space.
  it("is the ruled line and Retry, code point for code point", () => {
    expect(codePoints(CHECK_FAILED_COPY.body)).toEqual([
      87, 101, 32, 99, 97, 110, 39, 116, 32, 99, 104, 101, 99, 107, 32, 116,
      104, 105, 115, 32, 108, 105, 110, 107, 32, 114, 105, 103, 104, 116, 32,
      110, 111, 119, 32, 8212, 32, 110, 111, 116, 104, 105, 110, 103, 32, 105,
      115, 32, 119, 114, 111, 110, 103, 32, 119, 105, 116, 104, 32, 105, 116,
      46, 32, 84, 114, 121, 32, 97, 103, 97, 105, 110, 32, 105, 110, 32, 97, 32,
      109, 111, 109, 101, 110, 116, 46,
    ])
    expect(codePoints(CHECK_FAILED_COPY.retry)).toEqual([
      82, 101, 116, 114, 121,
    ])
  })
})

describe("validateNewPassword", () => {
  it("refuses fewer than 8 characters first, as the canvas checks", () => {
    expect(validateNewPassword("1234567", "1234567")).toBe(
      PASSWORD_ERRORS.SHORT
    )
    expect(validateNewPassword("1234567", "different")).toBe(
      PASSWORD_ERRORS.SHORT
    )
  })

  it("refuses two entries that differ", () => {
    expect(validateNewPassword("12345678", "12345679")).toBe(
      PASSWORD_ERRORS.MISMATCH
    )
  })

  it("accepts 8 matching characters", () => {
    expect(validateNewPassword("12345678", "12345678")).toBeNull()
  })

  // The API's min:8 counts characters (mb_strlen), not UTF-16 units: four
  // emoji are length 8 in JS and 4 to the API, which would answer 422.
  it("counts characters as the API does, not UTF-16 units", () => {
    const four = "\u{1F600}\u{1F600}\u{1F600}\u{1F600}"

    expect(four.length).toBe(8)
    expect(validateNewPassword(four, four)).toBe(PASSWORD_ERRORS.SHORT)
    expect(validateNewPassword(four + four, four + four)).toBeNull()
  })

  // Code points extracted from IP37:2197-2198 by script.
  it("is the drawn wording, code point for code point", () => {
    expect(codePoints(PASSWORD_ERRORS.SHORT)).toEqual([
      65, 116, 32, 108, 101, 97, 115, 116, 32, 56, 32, 99, 104, 97, 114, 97, 99,
      116, 101, 114, 115, 32, 8212, 32, 97, 32, 99, 111, 117, 112, 108, 101, 32,
      109, 111, 114, 101, 32, 119, 111, 114, 100, 115, 32, 105, 115, 32, 116,
      104, 101, 32, 101, 97, 115, 105, 101, 115, 116, 32, 119, 97, 121, 46,
    ])
    expect(codePoints(PASSWORD_ERRORS.MISMATCH)).toEqual([
      84, 104, 101, 32, 116, 119, 111, 32, 101, 110, 116, 114, 105, 101, 115,
      32, 100, 111, 110, 39, 116, 32, 109, 97, 116, 99, 104, 46,
    ])
  })
})

describe("signInPath and freshLinkPath", () => {
  it("send students to /learn and everyone else to /portal (Q5)", () => {
    expect(signInPath("STUDENT")).toBe("/learn")
    expect(signInPath("STAFF")).toBe("/portal")
    expect(signInPath(null)).toBe("/portal")
  })

  it("open the forgot card of the same app, staff when unknown", () => {
    expect(freshLinkPath("STUDENT")).toBe("/learn?view=forgot")
    expect(freshLinkPath("STAFF")).toBe("/portal?view=forgot")
    expect(freshLinkPath(null)).toBe("/portal?view=forgot")
  })
})

// Code points extracted from IP37:2185-2189 by script.
describe("badCopy", () => {
  it("sends USED to sign in and the staff EXPIRED and INVALID to a fresh link", () => {
    expect(badCopy("USED", "staff")).toMatchObject({
      to: "SIGN_IN",
      layout: "STAFF_BAD",
    })
    expect(badCopy("USED", "student")).toMatchObject({
      to: "SIGN_IN",
      layout: "STAFF_BAD",
    })
    expect(badCopy("EXPIRED", "staff")).toMatchObject({
      to: "FRESH_LINK",
      layout: "STAFF_BAD",
    })
    expect(badCopy("INVALID", "staff")).toMatchObject({
      to: "FRESH_LINK",
      layout: "STAFF_BAD",
    })
  })

  // Bundle 62 ruling 5, in SA38:125-129's layout: the student's own expired
  // card. Title and body code points extracted from README38:1329-1331 by
  // script (wraps collapsed): the ruling's two sentences, straight quotes, and
  // not SA38:127's curly quotes or its extra sentence. The button is SA38:128.
  it("is the ruled student EXPIRED card, back to sign in", () => {
    const c = badCopy("EXPIRED", "student")

    expect(c.to).toBe("SIGN_IN")
    expect(c.layout).toBe("STUDENT_EXPIRED")
    expect(codePoints(c.title)).toEqual([
      84, 104, 105, 115, 32, 108, 105, 110, 107, 32, 104, 97, 115, 32, 101, 120,
      112, 105, 114, 101, 100,
    ])
    expect(codePoints(c.body)).toEqual([
      65, 115, 107, 32, 121, 111, 117, 114, 32, 114, 101, 103, 105, 115, 116,
      114, 121, 32, 102, 111, 114, 32, 97, 32, 110, 101, 119, 32, 111, 110, 101,
      44, 32, 111, 114, 32, 117, 115, 101, 32, 39, 70, 111, 114, 103, 111, 116,
      32, 121, 111, 117, 114, 32, 112, 97, 115, 115, 119, 111, 114, 100, 39, 32,
      111, 110, 32, 116, 104, 101, 32, 115, 105, 103, 110, 45, 105, 110, 32,
      112, 97, 103, 101, 46,
    ])
    expect(`${c.title}. ${c.body}`).not.toMatch(/Nothing is wrong/)
    expect(codePoints(c.cta)).toEqual([
      66, 97, 99, 107, 32, 116, 111, 32, 115, 105, 103, 110, 32, 105, 110,
    ])
  })

  it("says nothing of an admin or an invitation to a student", () => {
    const { body } = badCopy("EXPIRED", "student")

    expect(body).not.toMatch(/admin|invitation/i)
  })

  it("is the drawn EXPIRED card", () => {
    const c = badCopy("EXPIRED", "staff")
    expect(codePoints(c.title)).toEqual([
      84, 104, 105, 115, 32, 108, 105, 110, 107, 32, 104, 97, 115, 32, 101, 120,
      112, 105, 114, 101, 100,
    ])
    expect(codePoints(c.body)).toEqual([
      73, 110, 118, 105, 116, 97, 116, 105, 111, 110, 32, 108, 105, 110, 107,
      115, 32, 119, 111, 114, 107, 32, 102, 111, 114, 32, 55, 32, 100, 97, 121,
      115, 32, 97, 110, 100, 32, 114, 101, 115, 101, 116, 32, 108, 105, 110,
      107, 115, 32, 102, 111, 114, 32, 54, 48, 32, 109, 105, 110, 117, 116, 101,
      115, 32, 8212, 32, 116, 104, 105, 115, 32, 111, 110, 101, 32, 104, 97,
      115, 32, 108, 97, 112, 115, 101, 100, 46, 32, 78, 111, 116, 104, 105, 110,
      103, 32, 105, 115, 32, 119, 114, 111, 110, 103, 32, 119, 105, 116, 104,
      32, 121, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 46, 32, 65,
      115, 107, 32, 121, 111, 117, 114, 32, 97, 100, 109, 105, 110, 32, 116,
      111, 32, 114, 101, 115, 101, 110, 100, 32, 116, 104, 101, 32, 105, 110,
      118, 105, 116, 97, 116, 105, 111, 110, 44, 32, 111, 114, 32, 114, 101,
      113, 117, 101, 115, 116, 32, 97, 32, 102, 114, 101, 115, 104, 32, 114,
      101, 115, 101, 116, 32, 108, 105, 110, 107, 32, 98, 101, 108, 111, 119,
      46,
    ])
    expect(codePoints(c.cta)).toEqual([
      82, 101, 113, 117, 101, 115, 116, 32, 97, 32, 102, 114, 101, 115, 104, 32,
      108, 105, 110, 107,
    ])
  })

  it("is the drawn USED card", () => {
    const c = badCopy("USED", "staff")
    expect(codePoints(c.title)).toEqual([
      84, 104, 105, 115, 32, 108, 105, 110, 107, 32, 119, 97, 115, 32, 97, 108,
      114, 101, 97, 100, 121, 32, 117, 115, 101, 100,
    ])
    expect(codePoints(c.body)).toEqual([
      65, 32, 112, 97, 115, 115, 119, 111, 114, 100, 32, 104, 97, 115, 32, 97,
      108, 114, 101, 97, 100, 121, 32, 98, 101, 101, 110, 32, 115, 101, 116, 32,
      119, 105, 116, 104, 32, 116, 104, 105, 115, 32, 108, 105, 110, 107, 46,
      32, 73, 102, 32, 116, 104, 97, 116, 32, 119, 97, 115, 32, 121, 111, 117,
      44, 32, 106, 117, 115, 116, 32, 115, 105, 103, 110, 32, 105, 110, 46, 32,
      73, 102, 32, 105, 116, 32, 119, 97, 115, 110, 39, 116, 44, 32, 114, 101,
      113, 117, 101, 115, 116, 32, 97, 32, 114, 101, 115, 101, 116, 32, 108,
      105, 110, 107, 32, 110, 111, 119, 32, 8212, 32, 114, 101, 115, 101, 116,
      116, 105, 110, 103, 32, 115, 105, 103, 110, 115, 32, 116, 104, 101, 32,
      111, 116, 104, 101, 114, 32, 115, 101, 115, 115, 105, 111, 110, 32, 111,
      117, 116, 46,
    ])
    expect(codePoints(c.cta)).toEqual([
      71, 111, 32, 116, 111, 32, 115, 105, 103, 110, 32, 105, 110,
    ])
  })

  it("is the drawn INVALID card", () => {
    const c = badCopy("INVALID", "staff")
    expect(codePoints(c.title)).toEqual([
      84, 104, 105, 115, 32, 108, 105, 110, 107, 32, 105, 115, 110, 39, 116, 32,
      114, 105, 103, 104, 116,
    ])
    expect(codePoints(c.body)).toEqual([
      84, 104, 101, 32, 108, 105, 110, 107, 32, 105, 115, 32, 105, 110, 99, 111,
      109, 112, 108, 101, 116, 101, 32, 111, 114, 32, 119, 97, 115, 32, 109,
      105, 115, 116, 121, 112, 101, 100, 32, 8212, 32, 108, 105, 110, 107, 115,
      32, 102, 114, 111, 109, 32, 101, 109, 97, 105, 108, 32, 115, 111, 109,
      101, 116, 105, 109, 101, 115, 32, 98, 114, 101, 97, 107, 32, 97, 99, 114,
      111, 115, 115, 32, 108, 105, 110, 101, 115, 46, 32, 79, 112, 101, 110, 32,
      116, 104, 101, 32, 111, 114, 105, 103, 105, 110, 97, 108, 32, 101, 109,
      97, 105, 108, 32, 97, 110, 100, 32, 117, 115, 101, 32, 105, 116, 115, 32,
      98, 117, 116, 116, 111, 110, 44, 32, 111, 114, 32, 114, 101, 113, 117,
      101, 115, 116, 32, 97, 32, 102, 114, 101, 115, 104, 32, 108, 105, 110,
      107, 32, 98, 101, 108, 111, 119, 46,
    ])
    expect(codePoints(c.cta)).toEqual([
      82, 101, 113, 117, 101, 115, 116, 32, 97, 32, 102, 114, 101, 115, 104, 32,
      108, 105, 110, 107,
    ])
  })
})

// Code points extracted from IP37:118-139, SA37:119-120 and README37 by script.
describe("the card's words", () => {
  it("are the drawn labels, placeholder, done line, buttons and footer", () => {
    expect(codePoints(SET_PASSWORD_COPY.title)).toEqual([
      67, 104, 111, 111, 115, 101, 32, 97, 32, 110, 101, 119, 32, 112, 97, 115,
      115, 119, 111, 114, 100,
    ])
    expect(codePoints(SET_PASSWORD_COPY.newLabel)).toEqual([
      78, 101, 119, 32, 112, 97, 115, 115, 119, 111, 114, 100, 32, 8212, 32, 97,
      116, 32, 108, 101, 97, 115, 116, 32, 56, 32, 99, 104, 97, 114, 97, 99,
      116, 101, 114, 115,
    ])
    expect(codePoints(SET_PASSWORD_COPY.againLabel)).toEqual([
      84, 121, 112, 101, 32, 105, 116, 32, 97, 103, 97, 105, 110,
    ])
    expect(codePoints(SET_PASSWORD_COPY.placeholder)).toEqual([
      8226, 8226, 8226, 8226, 8226, 8226, 8226, 8226,
    ])
    expect(codePoints(SET_PASSWORD_COPY.done)).toEqual([
      89, 111, 117, 114, 32, 112, 97, 115, 115, 119, 111, 114, 100, 32, 105,
      115, 32, 115, 101, 116, 46, 32, 69, 118, 101, 114, 121, 32, 111, 116, 104,
      101, 114, 32, 115, 101, 115, 115, 105, 111, 110, 32, 111, 110, 32, 116,
      104, 105, 115, 32, 97, 99, 99, 111, 117, 110, 116, 32, 104, 97, 115, 32,
      98, 101, 101, 110, 32, 115, 105, 103, 110, 101, 100, 32, 111, 117, 116,
      46,
    ])
    expect(codePoints(SET_PASSWORD_COPY.set)).toEqual([
      83, 101, 116, 32, 112, 97, 115, 115, 119, 111, 114, 100,
    ])
    expect(codePoints(SET_PASSWORD_COPY.goToSignIn)).toEqual([
      71, 111, 32, 116, 111, 32, 115, 105, 103, 110, 32, 105, 110,
    ])
    expect(codePoints(SET_PASSWORD_COPY.footer)).toEqual([
      84, 104, 105, 115, 32, 112, 97, 103, 101, 32, 99, 97, 109, 101, 32, 102,
      114, 111, 109, 32, 97, 32, 108, 105, 110, 107, 32, 101, 109, 97, 105, 108,
      101, 100, 32, 116, 111, 32, 121, 111, 117, 32, 8212, 32, 116, 104, 101,
      32, 108, 105, 110, 107, 32, 119, 111, 114, 107, 115, 32, 111, 110, 99,
      101, 46, 32, 78, 111, 116, 104, 105, 110, 103, 32, 97, 98, 111, 117, 116,
      32, 121, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 32, 105, 115,
      32, 115, 104, 111, 119, 110, 32, 117, 110, 116, 105, 108, 32, 116, 104,
      101, 32, 112, 97, 115, 115, 119, 111, 114, 100, 32, 105, 115, 32, 115,
      101, 116, 46,
    ])
  })

  // Code points extracted from README38:1318-1319 (bundle 62 ruling 1) by
  // script, the line wrap collapsed to one space.
  it("is the ruled staff sub-line, naming the institution", () => {
    expect(codePoints(staffSubLine("University of Lagos"))).toEqual([
      67, 104, 111, 111, 115, 101, 32, 97, 32, 110, 101, 119, 32, 112, 97, 115,
      115, 119, 111, 114, 100, 32, 102, 111, 114, 32, 121, 111, 117, 114, 32,
      85, 110, 105, 118, 101, 114, 115, 105, 116, 121, 32, 111, 102, 32, 76, 97,
      103, 111, 115, 32, 115, 116, 97, 102, 102, 32, 97, 99, 99, 111, 117, 110,
      116, 46,
    ])
    expect(staffSubLine("Covenant University")).toBe(
      "Choose a new password for your Covenant University staff account."
    )
    expect(staffSubLine("University of Lagos")).not.toMatch(/QHub/)
  })

  // Code points extracted from SA38:132 by script; its second sentence is
  // bundle 62 ruling 2's line (README38:1322).
  it("is SA38:132's student sub-line, which never names matric", () => {
    expect(codePoints(studentSubLine("University of Lagos"))).toEqual([
      70, 111, 114, 32, 121, 111, 117, 114, 32, 85, 110, 105, 118, 101, 114,
      115, 105, 116, 121, 32, 111, 102, 32, 76, 97, 103, 111, 115, 32, 115, 116,
      117, 100, 101, 110, 116, 32, 97, 99, 99, 111, 117, 110, 116, 46, 32, 83,
      105, 103, 110, 32, 105, 110, 32, 119, 105, 116, 104, 32, 116, 104, 101,
      32, 100, 101, 116, 97, 105, 108, 115, 32, 111, 110, 32, 121, 111, 117,
      114, 32, 97, 100, 109, 105, 115, 115, 105, 111, 110, 32, 108, 101, 116,
      116, 101, 114, 46,
    ])
    expect(studentSubLine("Covenant University")).toBe(
      "For your Covenant University student account. Sign in with the details on your admission letter."
    )
    expect(studentSubLine("University of Lagos")).not.toMatch(/matric/i)
  })

  // With no institution name (no branding came back) the slot collapses with
  // its separator: never two spaces in a row, never a space at either end.
  it("collapses the name slot when no institution name resolved", () => {
    for (const missing of ["", " ", "\t "]) {
      for (const subLine of [staffSubLine(missing), studentSubLine(missing)]) {
        expect(subLine).not.toContain("  ")
        expect(subLine).toBe(subLine.trim())
      }

      expect(staffSubLine(missing)).toBe(
        "Choose a new password for your staff account."
      )
      expect(studentSubLine(missing)).toBe(
        "For your student account. Sign in with the details on your admission letter."
      )
    }
  })
})

// The invitation state, drawn on the staff card at IP39:116-117. Phase 4's
// API is the first that can tell this page a link is an invitation; before it,
// every link the page saw was a reset and the reset card was the only one.
describe("the invitation card's words", () => {
  // Code points extracted from IP39:116 by script.
  it("is the drawn welcome title, code point for code point", () => {
    expect(codePoints(INVITE_TITLE)).toEqual([
      87, 101, 108, 99, 111, 109, 101, 32, 116, 111, 32, 116, 104, 101, 32, 112,
      111, 114, 116, 97, 108,
    ])
  })

  // Code points extracted from IP39:117 by script, with the tenant's name
  // where the canvas writes University of Lagos.
  it("is the drawn invitation sub-line, code point for code point", () => {
    expect(codePoints(inviteSubLine("University of Lagos"))).toEqual([
      67, 104, 111, 111, 115, 101, 32, 97, 32, 112, 97, 115, 115, 119, 111, 114,
      100, 32, 102, 111, 114, 32, 121, 111, 117, 114, 32, 85, 110, 105, 118,
      101, 114, 115, 105, 116, 121, 32, 111, 102, 32, 76, 97, 103, 111, 115, 32,
      97, 99, 99, 111, 117, 110, 116, 46, 32, 89, 111, 117, 39, 108, 108, 32,
      115, 105, 103, 110, 32, 105, 110, 32, 119, 105, 116, 104, 32, 105, 116,
      32, 102, 114, 111, 109, 32, 110, 111, 119, 32, 111, 110, 46,
    ])
    expect(inviteSubLine("Covenant University")).toBe(
      "Choose a password for your Covenant University account. You'll sign in with it from now on."
    )
  })

  // The same own-separator rule as the other two sub-lines (bundle 62 ruling
  // 6e): no double space, no space at either end.
  it("collapses the name slot when no institution name resolved", () => {
    for (const missing of ["", " ", "\t "]) {
      expect(inviteSubLine(missing)).toBe(
        "Choose a password for your account. You'll sign in with it from now on."
      )
      expect(inviteSubLine(missing)).not.toContain("  ")
      expect(inviteSubLine(missing)).toBe(inviteSubLine(missing).trim())
    }
  })

  // Why the canvas draws a second title at all: an invitee has no password to
  // replace, and the page never names the account either way.
  it("says nothing of a NEW password, and names no account", () => {
    const card = `${INVITE_TITLE} ${inviteSubLine("University of Lagos")}`

    expect(card).not.toMatch(/new password/i)
    expect(card).not.toMatch(/staff|student|matric|lecturer/i)
  })
})

describe("validCardCopy", () => {
  const uol = "University of Lagos"

  it("greets an invitation with the drawn card, on the staff side", () => {
    expect(validCardCopy("staff", uol, "INVITE")).toEqual({
      title: INVITE_TITLE,
      subLine: inviteSubLine(uol),
    })
  })

  // Resets keep exactly what shipped — bundle 62 ruling 1's sub-line under
  // "Choose a new password" — and so does a check that named no purpose.
  it("keeps the reset card for a reset, and for no purpose at all", () => {
    for (const purpose of ["RESET", null] as const) {
      expect(validCardCopy("staff", uol, purpose)).toEqual({
        title: SET_PASSWORD_COPY.title,
        subLine: staffSubLine(uol),
      })
    }
  })

  // SA39 draws no invitation state: its set-password card carries the reset
  // words and nothing else, and the canvas has no invitation copy anywhere.
  // Every invitation the API issues today is for a staff account, so this is
  // unreachable as well as undrawn — the student card keeps the one thing that
  // IS drawn rather than borrowing the portal's welcome.
  it("keeps the student card's drawn reset words, even for an invitation", () => {
    for (const purpose of ["INVITE", "RESET", null] as const) {
      expect(validCardCopy("student", uol, purpose)).toEqual({
        title: SET_PASSWORD_COPY.title,
        subLine: studentSubLine(uol),
      })
    }
    expect(validCardCopy("student", uol, "INVITE").title).not.toBe(INVITE_TITLE)
  })

  // The failure this shape exists to prevent: a welcome over a sub-line that
  // tells the reader to choose a NEW password, or the reverse.
  it("never pairs one purpose's title with the other's sub-line", () => {
    for (const card of ["staff", "student"] as const) {
      for (const purpose of ["INVITE", "RESET", null] as const) {
        const { title, subLine } = validCardCopy(card, uol, purpose)
        const welcome = title === INVITE_TITLE

        expect(subLine === inviteSubLine(uol)).toBe(welcome)
      }
    }
  })
})

describe("setButtonLabel", () => {
  // Bundle 62 ruling 6b, in SA38:1455's order: done wins, then pending.
  it("reads Setting… while the submit is pending", () => {
    expect(setButtonLabel(false, true)).toBe(PENDING_LABELS.SET)
  })

  it("reads Set password when idle and Go to sign in once set", () => {
    expect(codePoints(setButtonLabel(false, false))).toEqual([
      83, 101, 116, 32, 112, 97, 115, 115, 119, 111, 114, 100,
    ])
    expect(codePoints(setButtonLabel(true, false))).toEqual([
      71, 111, 32, 116, 111, 32, 115, 105, 103, 110, 32, 105, 110,
    ])
    expect(setButtonLabel(true, true)).toBe(SET_PASSWORD_COPY.goToSignIn)
  })
})

describe("legacyResetTarget", () => {
  it("forwards the token, encoded", () => {
    expect(legacyResetTarget("a b")).toBe("/set-password?token=a%20b")
    expect(legacyResetTarget("x&y=z")).toBe("/set-password?token=x%26y%3Dz")
  })

  it("takes the first of a repeated token", () => {
    expect(legacyResetTarget(["one", "two"])).toBe("/set-password?token=one")
  })

  it("lands on the bare page with no token", () => {
    expect(legacyResetTarget(undefined)).toBe("/set-password")
    expect(legacyResetTarget("")).toBe("/set-password")
  })
})

describe("afterSubmit", () => {
  const refusal = (status: number, code?: string) => ({
    ok: false as const,
    error: {
      status,
      message: "x",
      data: code === undefined ? {} : { error: { code } },
    },
  })

  it("routes by the 200's audience, over the check's", () => {
    const view = {
      state: "VALID" as const,
      audience: "STAFF" as const,
      purpose: "RESET" as const,
    }

    expect(afterSubmit(view, { ok: true, audience: "STUDENT" })).toEqual({
      view,
      line: null,
      done: { audience: "STUDENT" },
    })
  })

  it("keeps a student on /learn when the check named no audience", () => {
    const step = afterSubmit(
      { state: "VALID", audience: null, purpose: "RESET" },
      { ok: true, audience: "STUDENT" }
    )

    expect(step.done).toEqual({ audience: "STUDENT" })
    expect(signInPath(step.done?.audience ?? null)).toBe("/learn")
  })

  it("falls back to the check's audience when the 200 names none", () => {
    expect(
      afterSubmit(
        { state: "VALID", audience: "STUDENT", purpose: "RESET" },
        { ok: true, audience: null }
      ).done
    ).toEqual({ audience: "STUDENT" })
    expect(
      afterSubmit(
        { state: "VALID", audience: null, purpose: null },
        { ok: true, audience: null }
      ).done
    ).toEqual({ audience: null })
  })

  it("turns each bad-token code into its own card, keeping the audience", () => {
    const view = {
      state: "VALID" as const,
      audience: "STUDENT" as const,
      purpose: "RESET" as const,
    }

    for (const [code, state] of [
      ["TOKEN_EXPIRED", "EXPIRED"],
      ["TOKEN_USED", "USED"],
      ["TOKEN_INVALID", "INVALID"],
    ] as const) {
      expect(afterSubmit(view, refusal(400, code))).toEqual({
        view: { state, audience: "STUDENT", purpose: "RESET" },
        line: null,
        done: null,
      })
    }
  })

  // The purpose only ever came from the check, so it has to survive the
  // submit: a link that lapses between load and press is still an invitation,
  // and the EXPIRED card it lands on is the one that says to ask an admin to
  // resend (IP39:2187).
  it("keeps the purpose on the card a lapsed invitation falls to", () => {
    const view = {
      state: "VALID" as const,
      audience: "STAFF" as const,
      purpose: "INVITE" as const,
    }

    expect(afterSubmit(view, refusal(400, "TOKEN_EXPIRED")).view).toEqual({
      state: "EXPIRED",
      audience: "STAFF",
      purpose: "INVITE",
    })
    expect(afterSubmit(view, refusal(400, "TOKEN_USED")).view.purpose).toBe(
      "INVITE"
    )
  })

  it("leaves the form up with the too-many line on the limiter", () => {
    const view = {
      state: "VALID" as const,
      audience: "STAFF" as const,
      purpose: "RESET" as const,
    }

    expect(afterSubmit(view, refusal(429, "TOO_MANY_ATTEMPTS"))).toEqual({
      view,
      line: "TOO_MANY",
      done: null,
    })
    expect(afterSubmit(view, refusal(429))).toEqual({
      view,
      line: "TOO_MANY",
      done: null,
    })
  })

  it("leaves the form up with the failed line on a 5xx or no response", () => {
    const view = {
      state: "VALID" as const,
      audience: "STAFF" as const,
      purpose: "RESET" as const,
    }

    expect(afterSubmit(view, refusal(500))).toEqual({
      view,
      line: "FAILED",
      done: null,
    })
    expect(afterSubmit(view, { ok: false, error: null })).toEqual({
      view,
      line: "FAILED",
      done: null,
    })
  })
})

describe("setPasswordPage", () => {
  const valid = {
    view: {
      state: "VALID" as const,
      audience: "STAFF" as const,
      purpose: "RESET" as const,
    },
    line: null,
    done: null,
    pending: false,
  }
  const answer = {
    state: "VALID" as const,
    audience: "STUDENT" as const,
    purpose: "RESET" as const,
  }

  it("opens checking, or INVALID with no token, with nothing pending", () => {
    expect(initialPage("tok")).toEqual({
      view: { state: "CHECKING", audience: null, purpose: null },
      line: null,
      done: null,
      pending: false,
    })
    expect(initialPage(null).view.state).toBe("INVALID")
  })

  // Bundle 62 ruling 6a: the failed-check fallback to the staff form is gone.
  it("shows the can't-check state when the check fails, not the form", () => {
    const page = setPasswordPage(initialPage("tok"), { type: "CHECK_FAILED" })

    expect(page.view).toEqual({
      state: "CHECK_FAILED",
      audience: null,
      purpose: null,
    })
    expect(page.pending).toBe(false)
  })

  it("holds Retry while it asks again, then shows the answer", () => {
    const failed = setPasswordPage(initialPage("tok"), { type: "CHECK_FAILED" })
    const retrying = setPasswordPage(failed, { type: "PRESSED" })

    expect(retrying.pending).toBe(true)
    expect(retrying.view.state).toBe("CHECK_FAILED")

    const answered = setPasswordPage(retrying, {
      type: "CHECKED",
      result: answer,
    })
    expect(answered.view).toEqual({
      state: "VALID",
      audience: "STUDENT",
      purpose: "RESET",
    })
    expect(answered.pending).toBe(false)
  })

  it("stays on the can't-check state when Retry fails again", () => {
    const failed = setPasswordPage(initialPage("tok"), { type: "CHECK_FAILED" })
    const again = setPasswordPage(
      setPasswordPage(failed, { type: "PRESSED" }),
      {
        type: "CHECK_FAILED",
      }
    )

    expect(again.view.state).toBe("CHECK_FAILED")
    expect(again.pending).toBe(false)
  })

  // Bundle 62 ruling 6b: "Setting…" and disabled while the submit is out.
  it("holds the button while a submit is out, and releases it on any answer", () => {
    const setting = setPasswordPage(valid, { type: "PRESSED" })
    expect(setting.pending).toBe(true)

    for (const settled of [
      { ok: true as const, audience: "STAFF" as const },
      { ok: false as const, error: { status: 429 } },
      { ok: false as const, error: { status: 500 } },
      {
        ok: false as const,
        error: { status: 400, data: { error: { code: "TOKEN_USED" } } },
      },
    ]) {
      expect(
        setPasswordPage(setting, { type: "SUBMITTED", settled }).pending
      ).toBe(false)
    }
  })

  it("clears the last Q7 line when the next submit goes out", () => {
    const limited = setPasswordPage(
      setPasswordPage(valid, { type: "PRESSED" }),
      {
        type: "SUBMITTED",
        settled: { ok: false, error: { status: 429 } },
      }
    )
    expect(limited.line).toBe("TOO_MANY")

    expect(setPasswordPage(limited, { type: "PRESSED" }).line).toBeNull()
  })

  // The whole wiring, end to end through the reducer: the check answers
  // INVITE and the words over the form become the drawn invitation card.
  it("opens the invitation card when the check says the link is one", () => {
    const page = setPasswordPage(initialPage("tok"), {
      type: "CHECKED",
      result: { state: "VALID", audience: "STAFF", purpose: "INVITE" },
    })

    expect(page.view.state).toBe("VALID")
    expect(
      validCardCopy("staff", "University of Lagos", page.view.purpose)
    ).toEqual({
      title: INVITE_TITLE,
      subLine: inviteSubLine("University of Lagos"),
    })
  })

  // The same reducer with the same token and a reset answer paints what
  // shipped, unchanged.
  it("opens the reset card when the check says RESET", () => {
    const page = setPasswordPage(initialPage("tok"), {
      type: "CHECKED",
      result: { state: "VALID", audience: "STAFF", purpose: "RESET" },
    })

    expect(
      validCardCopy("staff", "University of Lagos", page.view.purpose).title
    ).toBe(SET_PASSWORD_COPY.title)
  })

  it("takes the submit's outcome from afterSubmit", () => {
    const setting = setPasswordPage(valid, { type: "PRESSED" })

    expect(
      setPasswordPage(setting, {
        type: "SUBMITTED",
        settled: { ok: true, audience: "STUDENT" },
      })
    ).toEqual({
      view: valid.view,
      line: null,
      done: { audience: "STUDENT" },
      pending: false,
    })
  })
})

describe("the set-password calls", () => {
  beforeEach(() => {
    post.mockReset()
  })

  it("checks the token in the body", async () => {
    post.mockResolvedValue({
      state: "USED",
      audience: "STAFF",
      purpose: "RESET",
    })

    await expect(checkSetPasswordToken("tok")).resolves.toEqual({
      state: "USED",
      audience: "STAFF",
      purpose: "RESET",
    })
    expect(post).toHaveBeenCalledWith("/auth/set-password/check", {
      token: "tok",
    })
  })

  it("reads the audience off the reset's 200", async () => {
    post.mockResolvedValue({
      message: "Password reset successful.",
      audience: "STUDENT",
    })

    await expect(resetPasswordWithToken("tok", "12345678")).resolves.toEqual({
      audience: "STUDENT",
    })
    expect(post).toHaveBeenCalledWith("/auth/reset-password", {
      token: "tok",
      newPassword: "12345678",
    })
  })

  it("has no audience when the 200 names none, or one it does not know", async () => {
    post.mockResolvedValueOnce({ message: "Password reset successful." })
    await expect(resetPasswordWithToken("t", "12345678")).resolves.toEqual({
      audience: null,
    })

    post.mockResolvedValueOnce({ audience: "ADMIN" })
    await expect(resetPasswordWithToken("t", "12345678")).resolves.toEqual({
      audience: null,
    })

    post.mockResolvedValueOnce(undefined)
    await expect(resetPasswordWithToken("t", "12345678")).resolves.toEqual({
      audience: null,
    })
  })
})
