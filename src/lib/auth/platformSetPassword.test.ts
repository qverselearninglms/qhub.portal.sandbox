import { describe, expect, it } from "vitest"

import { platformSetPasswordTitle } from "@/lib/auth/platformSetPassword"

/**
 * The console set-password title flips only for a reset link.
 *
 * The code points below were extracted by script from the design handoff —
 * README37:1185 for the reset title and MI37:138 for the invitation title —
 * so a retyped string that merely looks the same (a curly quote, a
 * non-breaking space) fails here.
 */
const RESET_CODE_POINTS = [
  0x43, 0x68, 0x6f, 0x6f, 0x73, 0x65, 0x20, 0x61, 0x20, 0x6e, 0x65, 0x77, 0x20,
  0x70, 0x61, 0x73, 0x73, 0x77, 0x6f, 0x72, 0x64,
]
const WELCOME_CODE_POINTS = [
  0x57, 0x65, 0x6c, 0x63, 0x6f, 0x6d, 0x65, 0x20, 0x74, 0x6f, 0x20, 0x51, 0x48,
  0x75, 0x62,
]

const codePoints = (s: string) => Array.from(s).map((c) => c.codePointAt(0))

describe("platformSetPasswordTitle", () => {
  it("reads 'Choose a new password' when the link's purpose is RESET", () => {
    expect(codePoints(platformSetPasswordTitle("RESET"))).toEqual(
      RESET_CODE_POINTS
    )
  })

  it("keeps the invitation title when the link carries no purpose", () => {
    expect(codePoints(platformSetPasswordTitle(null))).toEqual(
      WELCOME_CODE_POINTS
    )
  })

  it.each(["INVITE", "reset", ""])(
    "keeps the invitation title for purpose %j",
    (purpose) => {
      expect(codePoints(platformSetPasswordTitle(purpose))).toEqual(
        WELCOME_CODE_POINTS
      )
    }
  )
})
