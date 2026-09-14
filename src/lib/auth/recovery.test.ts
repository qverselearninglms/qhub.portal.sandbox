import { describe, expect, it } from "vitest"

import {
  forgotOutcome,
  RECOVERY_LINES,
  resetOutcome,
} from "@/lib/auth/recovery"

/** The shape apiClient throws: the status, and the response body on data. */
const refusal = (status: number | undefined, code?: string) => ({
  message: "refused",
  status,
  data: code === undefined ? {} : { message: "refused", error: { code } },
})

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

describe("forgotOutcome", () => {
  it("reads a 429 as the limiter", () => {
    expect(forgotOutcome({ status: 429 })).toBe("TOO_MANY")
  })

  it("reads the limiter's code even without a status", () => {
    expect(
      forgotOutcome({ data: { error: { code: "TOO_MANY_ATTEMPTS" } } })
    ).toBe("TOO_MANY")
  })

  it("reads a 422 as an address the API would not accept", () => {
    expect(forgotOutcome({ status: 422 })).toBe("INVALID_EMAIL")
  })

  it("reads a 5xx as ours", () => {
    expect(forgotOutcome({ status: 500 })).toBe("FAILED")
  })

  it("reads no response at all as ours", () => {
    expect(forgotOutcome(null)).toBe("FAILED")
    expect(forgotOutcome(new Error("Network Error"))).toBe("FAILED")
  })

  it("reads an unexpected status as ours", () => {
    expect(forgotOutcome({ status: 404 })).toBe("FAILED")
  })
})

describe("resetOutcome", () => {
  it("maps each bad-token code to its state", () => {
    expect(resetOutcome(refusal(400, "TOKEN_EXPIRED"))).toBe("EXPIRED")
    expect(resetOutcome(refusal(400, "TOKEN_USED"))).toBe("USED")
    expect(resetOutcome(refusal(400, "TOKEN_INVALID"))).toBe("INVALID")
  })

  it("reads a 429 as the limiter", () => {
    expect(resetOutcome({ status: 429 })).toBe("TOO_MANY")
    expect(resetOutcome(refusal(429, "TOO_MANY_ATTEMPTS"))).toBe("TOO_MANY")
  })

  it("reads a 503, a bare 400 and no response as ours", () => {
    expect(resetOutcome({ status: 503 })).toBe("FAILED")
    expect(resetOutcome(refusal(400))).toBe("FAILED")
    expect(resetOutcome(null)).toBe("FAILED")
  })
})

describe("RECOVERY_LINES", () => {
  // Code points extracted from IP37:167 and IP37:170 by script, so a
  // hyphen standing in for the em dash, or a curly apostrophe, fails here.
  it("is the drawn request-failed line, code point for code point", () => {
    expect(codePoints(RECOVERY_LINES.FAILED)).toEqual([
      83, 111, 109, 101, 116, 104, 105, 110, 103, 32, 119, 101, 110, 116, 32,
      119, 114, 111, 110, 103, 32, 111, 110, 32, 111, 117, 114, 32, 115, 105,
      100, 101, 32, 8212, 32, 110, 111, 116, 104, 105, 110, 103, 32, 99, 104,
      97, 110, 103, 101, 100, 46, 32, 84, 114, 121, 32, 97, 103, 97, 105, 110,
      46,
    ])
  })

  it("is the drawn too-many-tries line, code point for code point", () => {
    expect(codePoints(RECOVERY_LINES.TOO_MANY)).toEqual([
      84, 111, 111, 32, 109, 97, 110, 121, 32, 116, 114, 105, 101, 115, 32,
      8212, 32, 119, 97, 105, 116, 32, 49, 48, 32, 109, 105, 110, 117, 116, 101,
      115, 46, 32, 89, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 32,
      105, 115, 32, 110, 111, 116, 32, 108, 111, 99, 107, 101, 100, 46,
    ])
  })
})
