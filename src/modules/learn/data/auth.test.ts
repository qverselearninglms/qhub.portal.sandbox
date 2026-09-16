import { describe, expect, it } from "vitest"

import { SCHOOL_NOT_FOUND } from "@/lib/tenant/chrome"
import {
  STUDENT_FORGOT_COPY,
  STUDENT_SIGN_IN_FOOTER,
  STUDENT_SIGN_IN_INACTIVE,
  STUDENT_SIGN_IN_MISMATCH,
  STUDENT_SIGN_IN_TOO_MANY,
  studentEmailLooksValid,
  studentSignInRefusal,
} from "@/modules/learn/data/auth"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

describe("studentSignInRefusal", () => {
  it("names a deactivated account (bundle 62 ruling 8)", () => {
    expect(
      studentSignInRefusal({
        status: 403,
        data: {
          message: "User account is inactive.",
          error: { code: "ACCOUNT_INACTIVE" },
        },
      })
    ).toBe(STUDENT_SIGN_IN_INACTIVE)
  })

  it("says the limiter refused, and that the account is not locked", () => {
    expect(
      studentSignInRefusal({
        status: 429,
        data: {
          message:
            "Too many tries \u2014 wait 10 minutes. Your account is not locked.",
          error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
        },
      })
    ).toBe(STUDENT_SIGN_IN_TOO_MANY)
    expect(studentSignInRefusal({ status: 429, data: {} })).toBe(
      STUDENT_SIGN_IN_TOO_MANY
    )
    expect(
      studentSignInRefusal({ data: { error: { code: "TOO_MANY_ATTEMPTS" } } })
    ).toBe(STUDENT_SIGN_IN_TOO_MANY)
  })

  it("says the address belongs to no school when the API finds none", () => {
    expect(
      studentSignInRefusal({
        status: 404,
        data: { message: "Unknown host [nowhere.qhub.localhost]." },
      })
    ).toBe(SCHOOL_NOT_FOUND)
  })

  it("keeps a wrong password and an unknown matric number generic", () => {
    expect(
      studentSignInRefusal({
        status: 401,
        data: { message: "Invalid credentials." },
      })
    ).toBe("Those details do not match. Check and try again.")
    expect(studentSignInRefusal(null)).toBe(STUDENT_SIGN_IN_MISMATCH)
    expect(studentSignInRefusal(new Error("Network Error"))).toBe(
      STUDENT_SIGN_IN_MISMATCH
    )
    expect(
      studentSignInRefusal({ status: 403, data: { error: { code: "OTHER" } } })
    ).toBe(STUDENT_SIGN_IN_MISMATCH)
  })

  it("leaves the two invitation refusals generic — SA39 draws neither", () => {
    // /auth/login serves both cards, so the codes can physically arrive here.
    // Nothing invitable reaches a student today, the Student App canvas has
    // no invitation copy at all, and both drawn sentences are staff-shaped
    // ("the link in your invitation", "ask your admin to resend it"). Showing
    // them here would ship portal copy on the student card; writing student
    // copy for them would be inventing it.
    expect(
      studentSignInRefusal({
        status: 403,
        data: {
          message:
            "This account hasn't been set up yet \u2014 set your password using the link in your invitation. Nothing is wrong with the password you typed.",
          error: { code: "ACCOUNT_NOT_SET_UP" },
        },
      })
    ).toBe(STUDENT_SIGN_IN_MISMATCH)
    expect(
      studentSignInRefusal({
        status: 403,
        data: {
          message:
            "Your invitation has expired \u2014 ask your admin to resend it. Invitations work for 7 days.",
          error: { code: "INVITATION_EXPIRED" },
        },
      })
    ).toBe(STUDENT_SIGN_IN_MISMATCH)
  })

  // Code points extracted from SA38:1474 by script; README38:1343-1345
  // (bundle 62 ruling 8) extracts to the same.
  it("is the drawn inactive line, code point for code point", () => {
    expect(codePoints(STUDENT_SIGN_IN_INACTIVE)).toEqual([
      89, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 32, 105, 115, 32,
      110, 111, 116, 32, 97, 99, 116, 105, 118, 101, 46, 32, 89, 111, 117, 114,
      32, 114, 101, 103, 105, 115, 116, 114, 121, 32, 99, 97, 110, 32, 114, 101,
      115, 116, 111, 114, 101, 32, 105, 116, 32, 8212, 32, 110, 111, 116, 104,
      105, 110, 103, 32, 105, 115, 32, 119, 114, 111, 110, 103, 32, 119, 105,
      116, 104, 32, 121, 111, 117, 114, 32, 112, 97, 115, 115, 119, 111, 114,
      100, 46,
    ])
  })

  // Code points extracted from SA38:1475 by script; README38:1346-1347
  // (bundle 62 ruling 9) extracts to the same.
  it("is the drawn too-many line, code point for code point", () => {
    expect(codePoints(STUDENT_SIGN_IN_TOO_MANY)).toEqual([
      84, 111, 111, 32, 109, 97, 110, 121, 32, 116, 114, 105, 101, 115, 32,
      8212, 32, 119, 97, 105, 116, 32, 49, 48, 32, 109, 105, 110, 117, 116, 101,
      115, 46, 32, 89, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 32,
      105, 115, 32, 110, 111, 116, 32, 108, 111, 99, 107, 101, 100, 46,
    ])
  })
})

describe("studentEmailLooksValid", () => {
  it("accepts an @ with something before it", () => {
    expect(studentEmailLooksValid("a@b")).toBe(true)
  })

  it("refuses an address with nothing before the @, or no @", () => {
    expect(studentEmailLooksValid("@b")).toBe(false)
    expect(studentEmailLooksValid("ab")).toBe(false)
    expect(studentEmailLooksValid("")).toBe(false)
  })
})

// Every array below was extracted from the bundle 37 Student App canvas by
// script, so a hyphen standing in for an em dash, a curly apostrophe or a
// reworded clause fails here rather than on the screen.
describe("the sign-in footer (SA37:72)", () => {
  it("is the drawn link, code point for code point", () => {
    expect(codePoints(STUDENT_SIGN_IN_FOOTER.link)).toEqual([
      70, 111, 114, 103, 111, 116, 32, 121, 111, 117, 114, 32, 112, 97, 115,
      115, 119, 111, 114, 100, 63,
    ])
  })

  it("is the drawn D1 sentence, code point for code point", () => {
    expect(codePoints(STUDENT_SIGN_IN_FOOTER.after)).toEqual([
      32, 65, 32, 114, 101, 115, 101, 116, 32, 108, 105, 110, 107, 32, 103, 111,
      101, 115, 32, 116, 111, 32, 116, 104, 101, 32, 101, 109, 97, 105, 108, 32,
      121, 111, 117, 32, 114, 101, 103, 105, 115, 116, 101, 114, 101, 100, 32,
      119, 105, 116, 104, 46, 32, 89, 111, 117, 114, 32, 97, 99, 99, 111, 117,
      110, 116, 32, 119, 97, 115, 32, 99, 114, 101, 97, 116, 101, 100, 32, 119,
      104, 101, 110, 32, 121, 111, 117, 32, 114, 101, 103, 105, 115, 116, 101,
      114, 101, 100, 32, 97, 110, 100, 32, 121, 111, 117, 114, 32, 97, 100, 109,
      105, 115, 115, 105, 111, 110, 32, 119, 97, 115, 32, 97, 99, 99, 101, 112,
      116, 101, 100, 46,
    ])
  })
})

describe("the forgot card", () => {
  it("is the drawn sub-line (SA37:92)", () => {
    expect(codePoints(STUDENT_FORGOT_COPY.sub)).toEqual([
      69, 110, 116, 101, 114, 32, 116, 104, 101, 32, 101, 109, 97, 105, 108, 32,
      121, 111, 117, 32, 114, 101, 103, 105, 115, 116, 101, 114, 101, 100, 32,
      119, 105, 116, 104, 32, 97, 110, 100, 32, 119, 101, 39, 108, 108, 32, 115,
      101, 110, 100, 32, 97, 32, 115, 105, 110, 103, 108, 101, 45, 117, 115,
      101, 32, 114, 101, 115, 101, 116, 32, 108, 105, 110, 107, 46, 32, 73, 116,
      32, 101, 120, 112, 105, 114, 101, 115, 32, 105, 110, 32, 54, 48, 32, 109,
      105, 110, 117, 116, 101, 115, 46,
    ])
  })

  it("is the drawn placeholder (SA37:94)", () => {
    expect(codePoints(STUDENT_FORGOT_COPY.placeholder)).toEqual([
      97, 46, 111, 107, 97, 102, 111, 114, 64, 103, 109, 97, 105, 108, 46, 99,
      111, 109,
    ])
  })

  it("is the drawn address error line (SA37:96)", () => {
    expect(codePoints(STUDENT_FORGOT_COPY.invalidEmail)).toEqual([
      84, 104, 97, 116, 32, 100, 111, 101, 115, 110, 39, 116, 32, 108, 111, 111,
      107, 32, 108, 105, 107, 101, 32, 97, 110, 32, 101, 109, 97, 105, 108, 32,
      97, 100, 100, 114, 101, 115, 115, 46,
    ])
  })

  it("is the drawn registry fallback line (SA37:99)", () => {
    expect(codePoints(STUDENT_FORGOT_COPY.registry)).toEqual([
      67, 97, 110, 39, 116, 32, 103, 101, 116, 32, 105, 110, 116, 111, 32, 116,
      104, 97, 116, 32, 101, 109, 97, 105, 108, 32, 101, 105, 116, 104, 101,
      114, 63, 32, 89, 111, 117, 114, 32, 114, 101, 103, 105, 115, 116, 114,
      121, 32, 99, 97, 110, 32, 117, 112, 100, 97, 116, 101, 32, 116, 104, 101,
      32, 97, 100, 100, 114, 101, 115, 115, 32, 111, 110, 32, 121, 111, 117,
      114, 32, 114, 101, 99, 111, 114, 100, 32, 8212, 32, 97, 115, 107, 32, 97,
      116, 32, 116, 104, 101, 32, 115, 116, 117, 100, 101, 110, 116, 32, 97,
      102, 102, 97, 105, 114, 115, 32, 111, 102, 102, 105, 99, 101, 46,
    ])
  })

  it("is the drawn sent body (SA37:103)", () => {
    expect(codePoints(STUDENT_FORGOT_COPY.sentBody)).toEqual([
      73, 102, 32, 116, 104, 97, 116, 32, 97, 100, 100, 114, 101, 115, 115, 32,
      98, 101, 108, 111, 110, 103, 115, 32, 116, 111, 32, 97, 32, 115, 116, 117,
      100, 101, 110, 116, 32, 97, 99, 99, 111, 117, 110, 116, 32, 104, 101, 114,
      101, 44, 32, 97, 32, 114, 101, 115, 101, 116, 32, 108, 105, 110, 107, 32,
      105, 115, 32, 111, 110, 32, 105, 116, 115, 32, 119, 97, 121, 46, 32, 73,
      116, 32, 119, 111, 114, 107, 115, 32, 111, 110, 99, 101, 32, 97, 110, 100,
      32, 101, 120, 112, 105, 114, 101, 115, 32, 105, 110, 32, 54, 48, 32, 109,
      105, 110, 117, 116, 101, 115, 46, 32, 65, 115, 107, 105, 110, 103, 32, 97,
      103, 97, 105, 110, 32, 119, 105, 116, 104, 105, 110, 32, 97, 32, 109, 105,
      110, 117, 116, 101, 32, 115, 101, 110, 100, 115, 32, 110, 111, 116, 104,
      105, 110, 103, 32, 110, 101, 119, 46,
    ])
  })

  it("is the drawn sameness line (SA37:106)", () => {
    expect(codePoints(STUDENT_FORGOT_COPY.sameness)).toEqual([
      84, 104, 101, 32, 115, 97, 109, 101, 32, 109, 101, 115, 115, 97, 103, 101,
      32, 115, 104, 111, 119, 115, 32, 119, 104, 101, 116, 104, 101, 114, 32,
      111, 114, 32, 110, 111, 116, 32, 116, 104, 101, 32, 97, 100, 100, 114,
      101, 115, 115, 32, 101, 120, 105, 115, 116, 115, 32, 8212, 32, 116, 104,
      97, 116, 32, 105, 115, 32, 100, 101, 108, 105, 98, 101, 114, 97, 116, 101,
      46,
    ])
  })

  it("is the drawn short labels (SA37:91, :93, :98, :102, :104)", () => {
    expect(STUDENT_FORGOT_COPY.title).toBe("Reset your password")
    expect(STUDENT_FORGOT_COPY.label).toBe("Your email")
    expect(STUDENT_FORGOT_COPY.send).toBe("Send reset link")
    expect(STUDENT_FORGOT_COPY.sentTitle).toBe("Check your email")
    expect(STUDENT_FORGOT_COPY.back).toBe("Back to sign in")
  })
})
