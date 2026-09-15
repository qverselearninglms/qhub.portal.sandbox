import { describe, expect, it } from "vitest"

import { SCHOOL_NOT_FOUND, staffEmailPlaceholder } from "@/lib/tenant/chrome"
import {
  FORGOT_INVALID_EMAIL,
  looksLikeEmail,
  portalSignInRefusal,
  SIGN_IN_INACTIVE,
  SIGN_IN_MISMATCH,
  SIGN_IN_TOO_MANY,
  SIGNED_OUT,
  signedOutCards,
} from "@/modules/portal/data/auth"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

describe("portalSignInRefusal", () => {
  it("names a deactivated account", () => {
    expect(
      portalSignInRefusal({
        status: 403,
        data: {
          message: "User account is inactive.",
          error: { code: "ACCOUNT_INACTIVE" },
        },
      })
    ).toBe(SIGN_IN_INACTIVE)
  })

  it("says the limiter refused, and that the account is not locked", () => {
    // The API's envelope (contract A), a bare 429 from a proxy, and the code
    // on its own all read as the limiter.
    expect(
      portalSignInRefusal({
        status: 429,
        data: {
          message:
            "Too many tries \u2014 wait 10 minutes. Your account is not locked.",
          error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
        },
      })
    ).toBe(SIGN_IN_TOO_MANY)
    expect(portalSignInRefusal({ status: 429, data: {} })).toBe(
      SIGN_IN_TOO_MANY
    )
    expect(
      portalSignInRefusal({ data: { error: { code: "TOO_MANY_ATTEMPTS" } } })
    ).toBe(SIGN_IN_TOO_MANY)
  })

  it("says the address belongs to no school when the API finds none", () => {
    expect(
      portalSignInRefusal({
        status: 404,
        data: { message: "Unknown host [nowhere.qhub.localhost]." },
      })
    ).toBe(SCHOOL_NOT_FOUND)
  })

  it("keeps a wrong password and an unknown address generic", () => {
    expect(
      portalSignInRefusal({
        status: 401,
        data: { message: "Invalid credentials." },
      })
    ).toBe("Those details do not match. Check and try again.")
    expect(portalSignInRefusal(null)).toBe(SIGN_IN_MISMATCH)
    expect(portalSignInRefusal(new Error("Network Error"))).toBe(
      SIGN_IN_MISMATCH
    )
    expect(
      portalSignInRefusal({ status: 403, data: { error: { code: "OTHER" } } })
    ).toBe(SIGN_IN_MISMATCH)
  })

  // Code points extracted from README38:1346-1347 (bundle 62 ruling 9) by
  // script; IP38:175 and SA38:1475 extract to the same.
  it("is the ruled too-many line, code point for code point", () => {
    expect(codePoints(SIGN_IN_TOO_MANY)).toEqual([
      84, 111, 111, 32, 109, 97, 110, 121, 32, 116, 114, 105, 101, 115, 32,
      8212, 32, 119, 97, 105, 116, 32, 49, 48, 32, 109, 105, 110, 117, 116, 101,
      115, 46, 32, 89, 111, 117, 114, 32, 97, 99, 99, 111, 117, 110, 116, 32,
      105, 115, 32, 110, 111, 116, 32, 108, 111, 99, 107, 101, 100, 46,
    ])
  })

  // Code points extracted from IP37:2222 by script.
  it("is the drawn inactive line, code point for code point", () => {
    expect(codePoints(SIGN_IN_INACTIVE)).toEqual([
      84, 104, 105, 115, 32, 97, 99, 99, 111, 117, 110, 116, 32, 104, 97, 115,
      32, 98, 101, 101, 110, 32, 100, 101, 97, 99, 116, 105, 118, 97, 116, 101,
      100, 46, 32, 73, 102, 32, 116, 104, 97, 116, 39, 115, 32, 117, 110, 101,
      120, 112, 101, 99, 116, 101, 100, 44, 32, 99, 111, 110, 116, 97, 99, 116,
      32, 121, 111, 117, 114, 32, 105, 110, 115, 116, 105, 116, 117, 116, 105,
      111, 110, 32, 97, 100, 109, 105, 110, 46,
    ])
  })
})

describe("looksLikeEmail", () => {
  it("accepts an @ with something before it", () => {
    expect(looksLikeEmail("a@b")).toBe(true)
  })

  it("refuses an address with nothing before the @, or no @", () => {
    expect(looksLikeEmail("@b")).toBe(false)
    expect(looksLikeEmail("ab")).toBe(false)
    expect(looksLikeEmail("")).toBe(false)
  })

  // Code points extracted from IP37:164 by script.
  it("pairs with the drawn error line, code point for code point", () => {
    expect(codePoints(FORGOT_INVALID_EMAIL)).toEqual([
      84, 104, 97, 116, 32, 100, 111, 101, 115, 110, 39, 116, 32, 108, 111, 111,
      107, 32, 108, 105, 107, 101, 32, 97, 110, 32, 101, 109, 97, 105, 108, 32,
      97, 100, 100, 114, 101, 115, 115, 46,
    ])
  })
})

describe("the forgot card's placeholder", () => {
  it("is on the institution's domain rule when one is set", () => {
    expect(staffEmailPlaceholder("unilag.edu.ng")).toBe("you@unilag.edu.ng")
  })

  // Code points extracted from README37 D12 FALLBACK by script.
  it("names no school when no rule is set", () => {
    const fallback = [
      121, 111, 117, 64, 121, 111, 117, 114, 32, 115, 99, 104, 111, 111, 108,
      39, 115, 32, 100, 111, 109, 97, 105, 110,
    ]

    expect(codePoints(staffEmailPlaceholder(null))).toEqual(fallback)
    expect(codePoints(staffEmailPlaceholder(undefined))).toEqual(fallback)
    expect(codePoints(staffEmailPlaceholder(""))).toEqual(fallback)
    expect(codePoints(staffEmailPlaceholder("   "))).toEqual(fallback)
  })
})

describe("signedOutCards", () => {
  it("opens on an empty sign-in card", () => {
    expect(SIGNED_OUT).toEqual({ view: "login", fpwEmail: "", signInEmail: "" })
  })

  it("carries the typed address to the forgot card and back (IP37:2218-2219)", () => {
    const forgot = signedOutCards(SIGNED_OUT, {
      type: "forgot",
      email: "a.bello@unilag.edu.ng",
    })
    expect(forgot).toEqual({
      view: "fpw",
      fpwEmail: "a.bello@unilag.edu.ng",
      signInEmail: "a.bello@unilag.edu.ng",
    })

    expect(signedOutCards(forgot, { type: "back" })).toEqual({
      view: "login",
      fpwEmail: "",
      signInEmail: "a.bello@unilag.edu.ng",
    })
  })

  it("opens the forgot card empty from /portal?view=forgot", () => {
    expect(signedOutCards(SIGNED_OUT, { type: "openForgot" })).toEqual({
      view: "fpw",
      fpwEmail: "",
      signInEmail: "",
    })
  })

  it("forgets the address typed before a forgot trip on sign-out", () => {
    // Forgot trip, back, signed in (the cards' state is kept meanwhile), then
    // signed out: the next sign-in card must not show that address.
    const back = signedOutCards(
      signedOutCards(SIGNED_OUT, {
        type: "forgot",
        email: "a.bello@unilag.edu.ng",
      }),
      { type: "back" }
    )

    expect(signedOutCards(back, { type: "signOut" })).toEqual(SIGNED_OUT)
    // And from the forgot card itself.
    expect(
      signedOutCards(
        signedOutCards(SIGNED_OUT, { type: "forgot", email: "x@y.z" }),
        { type: "signOut" }
      )
    ).toEqual(SIGNED_OUT)
  })
})
