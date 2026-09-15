import { describe, expect, it } from "vitest"

import {
  FORGOT_CARD_OPEN,
  forgotCard,
  forgotOutcome,
  PENDING_LABELS,
  RECOVERY_LINES,
  resetOutcome,
  sendButtonLabel,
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
  // Code points extracted from IP37:167 and IP37:170 by script (IP38:172 and
  // IP38:175 extract the same), so a hyphen standing in for the em dash, or a
  // curly apostrophe, fails here.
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

describe("PENDING_LABELS and sendButtonLabel", () => {
  // Bundle 62 ruling 6b. Code points extracted by script from IP38:2212 and
  // SA38:1441 ("Sending…") and SA38:1455 ("Setting…"); README38:1334-1335
  // extracts to the same, the ellipsis one character (U+2026).
  it("are the ruled in-progress labels, code point for code point", () => {
    expect(codePoints(PENDING_LABELS.SEND)).toEqual([
      83, 101, 110, 100, 105, 110, 103, 8230,
    ])
    expect(codePoints(PENDING_LABELS.SET)).toEqual([
      83, 101, 116, 116, 105, 110, 103, 8230,
    ])
  })

  it("reads Sending… only while the request is pending", () => {
    expect(sendButtonLabel(false, "Send reset link")).toBe("Send reset link")
    expect(sendButtonLabel(true, "Send reset link")).toBe(PENDING_LABELS.SEND)
  })
})

describe("forgotCard", () => {
  const limited = { ...FORGOT_CARD_OPEN, line: "TOO_MANY" as const }

  it("opens with nothing shown and nothing pending", () => {
    expect(FORGOT_CARD_OPEN).toEqual({
      invalid: false,
      line: null,
      pending: false,
      sent: false,
    })
  })

  it("holds the button and clears the Q7 line when a request goes out", () => {
    expect(forgotCard(limited, { type: "SEND" })).toEqual({
      ...FORGOT_CARD_OPEN,
      pending: true,
      line: null,
    })
  })

  it("releases the button on every answer", () => {
    const sending = forgotCard(FORGOT_CARD_OPEN, { type: "SEND" })

    expect(forgotCard(sending, { type: "SENT" }).pending).toBe(false)
    for (const status of [422, 429, 500]) {
      expect(
        forgotCard(sending, { type: "REFUSED", error: { status } }).pending
      ).toBe(false)
    }
  })

  it("shows the sent state on a 200, with no line", () => {
    const sending = forgotCard(limited, { type: "SEND" })

    expect(forgotCard(sending, { type: "SENT" })).toEqual({
      ...FORGOT_CARD_OPEN,
      sent: true,
    })
  })

  it("shows the limiter's line, and only that, on a 429", () => {
    const sending = forgotCard(
      { ...FORGOT_CARD_OPEN, line: "FAILED" },
      { type: "SEND" }
    )

    expect(
      forgotCard(sending, { type: "REFUSED", error: { status: 429 } })
    ).toEqual({ ...FORGOT_CARD_OPEN, line: "TOO_MANY" })
  })

  it("shows the failed line on a 5xx or no response", () => {
    const sending = forgotCard(FORGOT_CARD_OPEN, { type: "SEND" })

    expect(
      forgotCard(sending, { type: "REFUSED", error: { status: 503 } }).line
    ).toBe("FAILED")
    expect(forgotCard(sending, { type: "REFUSED", error: null }).line).toBe(
      "FAILED"
    )
  })

  it("shows the address line, with no Q7 line, on a 422", () => {
    const sending = forgotCard(limited, { type: "SEND" })

    expect(
      forgotCard(sending, { type: "REFUSED", error: { status: 422 } })
    ).toEqual({ ...FORGOT_CARD_OPEN, invalid: true })
  })

  it("clears only the address line on an edit", () => {
    const both = { ...FORGOT_CARD_OPEN, invalid: true, line: "FAILED" as const }

    expect(forgotCard(both, { type: "EDIT" })).toEqual({
      ...both,
      invalid: false,
    })
  })

  it("marks the address its own check refused, leaving the rest alone", () => {
    expect(forgotCard(limited, { type: "INVALID" })).toEqual({
      ...limited,
      invalid: true,
    })
  })
})
