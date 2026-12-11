import { describe, expect, it } from "vitest"

import { goLiveSchoolName } from "@/modules/institutions/drawer/go-live-school-name"

const KADUNA = {
  name: "Kaduna State University",
  // What the server resolves from the capitals of the name. The institution
  // is KASU; no rule reaches KASU from "Kaduna State University".
  shortName: "KSU",
}

describe("B207 ask 11 · what to call a school on the go-live card", () => {
  it("uses the short name once somebody has confirmed it", () => {
    expect(
      goLiveSchoolName({
        name: "Kaduna State University",
        shortName: "KASU",
        shortNameConfirmed: true,
      })
    ).toBe("KASU")
  })

  it("uses the full name while the short name is only derived", () => {
    expect(goLiveSchoolName({ ...KADUNA, shortNameConfirmed: false })).toBe(
      "Kaduna State University"
    )
  })

  it("treats an absent flag as unconfirmed, not as confirmed", () => {
    /*
     * THE DEPLOY CASE, and the reason the check is `=== true`. Nothing parses
     * the institution schema at runtime — the read is an unchecked cast — so a
     * console shipped ahead of the API gets `undefined` here on every school
     * in the estate. Reading that as confirmed would roll the original defect
     * back out to production for the duration of one deploy skew.
     */
    expect(goLiveSchoolName(KADUNA)).toBe("Kaduna State University")
    expect(goLiveSchoolName({ ...KADUNA, shortNameConfirmed: undefined })).toBe(
      "Kaduna State University"
    )
    expect(goLiveSchoolName({ ...KADUNA, shortNameConfirmed: null })).toBe(
      "Kaduna State University"
    )
  })

  it("does not quietly prefer whichever string is shorter", () => {
    /*
     * A confirmed short name wins because it was CONFIRMED, not because of
     * its length. Asserted with a confirmed short name that is LONGER than
     * the school's own name, so an implementation picking the shorter string
     * — or falling back when the short name "looks wrong" — fails here while
     * passing every case above.
     */
    expect(
      goLiveSchoolName({
        name: "Kano Poly",
        shortName: "KANO POLYTECHNIC",
        shortNameConfirmed: true,
      })
    ).toBe("KANO POLYTECHNIC")
  })
})
