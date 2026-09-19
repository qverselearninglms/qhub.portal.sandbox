import { describe, expect, it } from "vitest"

import {
  platformSetPasswordCopy,
  platformSetPasswordTitle,
} from "@/lib/auth/platformSetPassword"

/**
 * The console set-password title, sub-line and button flip only for a reset
 * link.
 *
 * The code points below were extracted by script — README37:1185 for the
 * reset title, MI37:138 for the invitation title, README38:1350-1352 (bundle
 * 62 ruling 11, wrapped lines collapsed to one space) for the reset sub-line
 * and button, and the page at HEAD 2aef2cf for the invitation sub-line and
 * button it already showed — so a retyped string that merely looks the same
 * (a curly quote, a non-breaking space) fails here.
 */
const RESET_CODE_POINTS = [
  0x43, 0x68, 0x6f, 0x6f, 0x73, 0x65, 0x20, 0x61, 0x20, 0x6e, 0x65, 0x77, 0x20,
  0x70, 0x61, 0x73, 0x73, 0x77, 0x6f, 0x72, 0x64,
]
const WELCOME_CODE_POINTS = [
  0x57, 0x65, 0x6c, 0x63, 0x6f, 0x6d, 0x65, 0x20, 0x74, 0x6f, 0x20, 0x51, 0x48,
  0x75, 0x62,
]

const RESET_SUBLINE_CODE_POINTS = [
  0x43, 0x68, 0x6f, 0x6f, 0x73, 0x65, 0x20, 0x61, 0x20, 0x6e, 0x65, 0x77, 0x20,
  0x70, 0x61, 0x73, 0x73, 0x77, 0x6f, 0x72, 0x64, 0x20, 0x66, 0x6f, 0x72, 0x20,
  0x79, 0x6f, 0x75, 0x72, 0x20, 0x51, 0x48, 0x75, 0x62, 0x20, 0x73, 0x74, 0x61,
  0x66, 0x66, 0x20, 0x61, 0x63, 0x63, 0x6f, 0x75, 0x6e, 0x74, 0x2e,
]
const RESET_BUTTON_CODE_POINTS = [
  0x53, 0x65, 0x74, 0x20, 0x6e, 0x65, 0x77, 0x20, 0x70, 0x61, 0x73, 0x73, 0x77,
  0x6f, 0x72, 0x64,
]
const INVITE_SUBLINE_CODE_POINTS = [
  0x53, 0x65, 0x74, 0x20, 0x79, 0x6f, 0x75, 0x72, 0x20, 0x70, 0x61, 0x73, 0x73,
  0x77, 0x6f, 0x72, 0x64, 0x20, 0x74, 0x6f, 0x20, 0x61, 0x63, 0x74, 0x69, 0x76,
  0x61, 0x74, 0x65, 0x20, 0x74, 0x68, 0x65, 0x20, 0x61, 0x63, 0x63, 0x6f, 0x75,
  0x6e, 0x74, 0x20, 0x79, 0x6f, 0x75, 0x72, 0x20, 0x61, 0x64, 0x6d, 0x69, 0x6e,
  0x20, 0x63, 0x72, 0x65, 0x61, 0x74, 0x65, 0x64, 0x2e,
]
// MI43:143, the activation button once the walk ends signed in (D15a).
const INVITE_BUTTON_CODE_POINTS = [
  0x53, 0x65, 0x74, 0x20, 0x70, 0x61, 0x73, 0x73, 0x77, 0x6f, 0x72, 0x64, 0x20,
  0x26, 0x20, 0x73, 0x69, 0x67, 0x6e, 0x20, 0x69, 0x6e,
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

describe("platformSetPasswordCopy", () => {
  it("reads the ruled reset sub-line and button when the purpose is RESET", () => {
    const copy = platformSetPasswordCopy("RESET")
    expect(codePoints(copy.title)).toEqual(RESET_CODE_POINTS)
    expect(codePoints(copy.subline)).toEqual(RESET_SUBLINE_CODE_POINTS)
    expect(codePoints(copy.button)).toEqual(RESET_BUTTON_CODE_POINTS)
  })

  it("keeps the activation sub-line and button for an invitation link", () => {
    const copy = platformSetPasswordCopy(null)
    expect(codePoints(copy.title)).toEqual(WELCOME_CODE_POINTS)
    expect(codePoints(copy.subline)).toEqual(INVITE_SUBLINE_CODE_POINTS)
    expect(codePoints(copy.button)).toEqual(INVITE_BUTTON_CODE_POINTS)
  })

  it.each(["INVITE", "reset", ""])(
    "shows activation copy, never a mix, for purpose %j",
    (purpose) => {
      const copy = platformSetPasswordCopy(purpose)
      expect(codePoints(copy.title)).toEqual(WELCOME_CODE_POINTS)
      expect(codePoints(copy.subline)).toEqual(INVITE_SUBLINE_CODE_POINTS)
      expect(codePoints(copy.button)).toEqual(INVITE_BUTTON_CODE_POINTS)
    }
  )
})
