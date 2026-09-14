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
import {
  afterSubmit,
  badCopy,
  freshLinkPath,
  fromCheck,
  fromCheckFailure,
  initialState,
  legacyResetTarget,
  PASSWORD_ERRORS,
  SET_PASSWORD_COPY,
  signInPath,
  staffSubLine,
  studentSubLine,
  validateNewPassword,
} from "@/lib/auth/setPassword"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

describe("initialState", () => {
  // Q6: a missing token is INVALID, and the page asks the API nothing.
  it("is INVALID, never CHECKING, with no token or a blank one", () => {
    for (const token of [null, undefined, "", "  "]) {
      expect(initialState(token)).toEqual({ state: "INVALID", audience: null })
    }
  })

  it("waits for the check when there is a token", () => {
    expect(initialState("0b7e3c1a")).toEqual({
      state: "CHECKING",
      audience: null,
    })
  })
})

describe("fromCheck", () => {
  it("keeps each state and its audience", () => {
    expect(
      fromCheck({ state: "VALID", audience: "STUDENT", purpose: "RESET" })
    ).toEqual({ state: "VALID", audience: "STUDENT" })
    expect(
      fromCheck({ state: "EXPIRED", audience: "STAFF", purpose: "RESET" })
    ).toEqual({ state: "EXPIRED", audience: "STAFF" })
    expect(
      fromCheck({ state: "USED", audience: "STUDENT", purpose: "RESET" })
    ).toEqual({ state: "USED", audience: "STUDENT" })
    expect(
      fromCheck({ state: "INVALID", audience: null, purpose: null })
    ).toEqual({ state: "INVALID", audience: null })
  })

  it("reads an answer that is not a state as a check that failed", () => {
    expect(fromCheck({ state: "LOCKED" } as never)).toEqual(fromCheckFailure())
    expect(fromCheck(undefined as never)).toEqual(fromCheckFailure())
  })

  it("drops an audience it does not know", () => {
    expect(
      fromCheck({ state: "VALID", audience: "ADMIN", purpose: null } as never)
    ).toEqual({ state: "VALID", audience: null })
  })
})

describe("fromCheckFailure", () => {
  it("opens the staff form and lets the submit decide", () => {
    expect(fromCheckFailure()).toEqual({ state: "VALID", audience: null })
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
  it("is the drawn EXPIRED card", () => {
    const c = badCopy("EXPIRED")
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
    const c = badCopy("USED")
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
    const c = badCopy("INVALID")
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

  // Code points extracted from README37:1180-1181 (bundle 60 SET-PASSWORD) by
  // script, the line wrap collapsed to one space.
  it("is the ruled staff sub-line, which names no institution", () => {
    expect(codePoints(staffSubLine())).toEqual([
      67, 104, 111, 111, 115, 101, 32, 97, 32, 110, 101, 119, 32, 112, 97, 115,
      115, 119, 111, 114, 100, 32, 102, 111, 114, 32, 121, 111, 117, 114, 32,
      81, 72, 117, 98, 32, 115, 116, 97, 102, 102, 32, 97, 99, 99, 111, 117,
      110, 116, 46,
    ])
  })

  it("is SA37:120's first sentence for students, never the matric one", () => {
    expect(codePoints(studentSubLine("University of Lagos"))).toEqual([
      70, 111, 114, 32, 121, 111, 117, 114, 32, 85, 110, 105, 118, 101, 114,
      115, 105, 116, 121, 32, 111, 102, 32, 76, 97, 103, 111, 115, 32, 115, 116,
      117, 100, 101, 110, 116, 32, 97, 99, 99, 111, 117, 110, 116, 46,
    ])
    expect(studentSubLine("University of Lagos")).not.toMatch(/matric/i)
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
    const view = { state: "VALID" as const, audience: "STAFF" as const }

    expect(afterSubmit(view, { ok: true, audience: "STUDENT" })).toEqual({
      view,
      line: null,
      done: { audience: "STUDENT" },
    })
  })

  it("keeps a student on /learn when the load-time check never answered", () => {
    const step = afterSubmit(fromCheckFailure(), {
      ok: true,
      audience: "STUDENT",
    })

    expect(step.done).toEqual({ audience: "STUDENT" })
    expect(signInPath(step.done?.audience ?? null)).toBe("/learn")
  })

  it("falls back to the check's audience when the 200 names none", () => {
    expect(
      afterSubmit(
        { state: "VALID", audience: "STUDENT" },
        { ok: true, audience: null }
      ).done
    ).toEqual({ audience: "STUDENT" })
    expect(
      afterSubmit(fromCheckFailure(), { ok: true, audience: null }).done
    ).toEqual({ audience: null })
  })

  it("turns each bad-token code into its own card, keeping the audience", () => {
    const view = { state: "VALID" as const, audience: "STUDENT" as const }

    for (const [code, state] of [
      ["TOKEN_EXPIRED", "EXPIRED"],
      ["TOKEN_USED", "USED"],
      ["TOKEN_INVALID", "INVALID"],
    ] as const) {
      expect(afterSubmit(view, refusal(400, code))).toEqual({
        view: { state, audience: "STUDENT" },
        line: null,
        done: null,
      })
    }
  })

  it("leaves the form up with the too-many line on the limiter", () => {
    const view = { state: "VALID" as const, audience: "STAFF" as const }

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
    const view = { state: "VALID" as const, audience: "STAFF" as const }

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
