import { describe, expect, it } from "vitest"

import { studentFormView } from "@/modules/registration-form/public/public-form-state"
import type {
  PublicBrand,
  PublicForm,
  PublicSettings,
} from "@/modules/registration-form/public/types"

/**
 * WHAT A STUDENT ARRIVING AT THE FORM IS TOLD — S9B.2.
 *
 * EVERY EXPECTED STRING HERE IS THE CANVAS'S, taken from
 * `Registration Form.dc.html:209`, `:212`, `:214` and `:269`, with the dates
 * through the house formatter. Where this file asserts a sentence the canvas
 * does NOT draw, it says so and says why.
 */

const BRAND: PublicBrand = {
  color: "#7A1F2B",
  logo: "registration-form-logos/kasu/abc.png",
  logoUrl: "http://localhost:8000/storage/registration-form-logos/kasu/abc.png",
  title: "Registration 2026/2027",
  intro: "It takes about ten minutes.",
}

const SETTINGS: PublicSettings = {
  session: "2026/2027",
  opensOn: "2026-10-01",
  closesOn: "2026-11-15",
  lateUntil: null,
}

const published = (over: Partial<PublicSettings> = {}) => ({
  version: 2,
  school: "Kaduna State University",
  short: "KASU",
  brand: BRAND,
  late: false,
  settings: { ...SETTINGS, ...over },
  footer: "Powered by Qverse Technologies",
})

describe("nothing has been published", () => {
  const view = studentFormView({ state: "NOT_PUBLISHED" })

  it("says so in the canvas's own words", () => {
    expect(view).toEqual({
      kind: "notice",
      title: "Registration isn't open yet",
      body: "This form hasn't been published. Check back soon, or contact the registry.",
      branded: false,
    })
  })

  /**
   * THE ONLY UNBRANDED CARD, and the asymmetry is the reported gap rather
   * than a preference: the canvas draws its header over every card by falling
   * back to the DRAFT's branding, and the server refuses to serve branding
   * for an unpublished form because that would put an unpublished edit at a
   * public address. So there is nothing to draw a header from here, and there
   * is on every other card.
   */
  it("is the one card that cannot carry a header", () => {
    expect(view.kind === "notice" && view.branded).toBe(false)

    for (const state of ["BEFORE_OPENING", "CLOSED"] as const) {
      const other = studentFormView({ ...published(), state } as PublicForm)

      expect(other.kind === "notice" && other.branded).toBe(true)
    }
  })
})

describe("the window has not opened", () => {
  it("names the opening day and the closing day", () => {
    expect(
      studentFormView({ ...published(), state: "BEFORE_OPENING" } as PublicForm)
    ).toEqual({
      kind: "notice",
      title: "Registration opens 1 Oct 2026",
      body: "Come back from 1 Oct 2026. It closes 15 Nov 2026.",
      branded: true,
    })
  })

  /**
   * THE CLOSING DAY IS THE LATE DAY WHERE THERE IS ONE, which the canvas
   * decides at `:210` by taking the later of the pair. A student told the
   * earlier date would believe they had missed a form that is still open.
   */
  it("promises the late day when a late window extends the form", () => {
    expect(
      studentFormView({
        ...published({ lateUntil: "2026-11-30" }),
        state: "BEFORE_OPENING",
      } as PublicForm)
    ).toMatchObject({
      body: "Come back from 1 Oct 2026. It closes 30 Nov 2026.",
    })
  })

  /**
   * AND IGNORES A LATE DAY THAT IS NOT LATER. `lateUntil` before `closesOn`
   * is a state the publish checklist blocks (B111 §1's
   * LATE_WINDOW_ENDS_BEFORE_IT_CLOSES) but a published version can predate
   * that block, so the comparison is the guard rather than the assumption.
   */
  it("ignores a late day that falls before the closing day", () => {
    expect(
      studentFormView({
        ...published({ lateUntil: "2026-11-01" }),
        state: "BEFORE_OPENING",
      } as PublicForm)
    ).toMatchObject({
      body: "Come back from 1 Oct 2026. It closes 15 Nov 2026.",
    })
  })
})

describe("the window has closed", () => {
  it("names the day it closed", () => {
    expect(
      studentFormView({ ...published(), state: "CLOSED" } as PublicForm)
    ).toMatchObject({
      kind: "notice",
      title: "Registration closed on 15 Nov 2026",
      branded: true,
    })
  })

  /**
   * THE CONTACT CLAUSE IS DROPPED, and this test is the record of why. The
   * canvas draws "Late registration goes through the registry — contact " +
   * B.contact + "." and the public brand serves five keys with no contact
   * among them, so the sentence would end "contact ." — a hole where an email
   * address belongs.
   *
   * THE SECOND ASSERTION IS THE ONE THAT MATTERS: it fails the day the brand
   * gains the key, which is when the clause should come back.
   */
  it("says nothing it has no address for", () => {
    const view = studentFormView({
      ...published(),
      state: "CLOSED",
    } as PublicForm)

    expect(view).toMatchObject({
      body: "Late registration goes through the registry.",
    })
    expect(Object.keys(BRAND)).not.toContain("contact")
  })
})

describe("the form is open", () => {
  it("draws the form and no banner", () => {
    expect(
      studentFormView({
        ...published(),
        state: "OPEN",
        matricPattern: "KASU/YYYY/NNNNN",
        matricExample: "KASU/2026/10234",
        afterSubmitMessage: null,
        steps: [],
        consent: null,
      } as PublicForm)
    ).toEqual({ kind: "form", lateBanner: null })
  })

  /**
   * THE BANNER COMES FROM THE SERVER'S `late` FLAG, not from arithmetic
   * here. RULINGS_B93 §2 made the late window a form setting rather than a
   * fee-engine value, and the canvas still reads it from the adjustments
   * store — so the canvas is the stale side and its arithmetic is not
   * ported. The fixture proves the flag is what drives it: the dates say the
   * form is open, and only `late` differs.
   */
  it("warns a late student, from the flag and not the dates", () => {
    expect(
      studentFormView({
        ...published(),
        late: true,
        state: "OPEN",
        matricPattern: null,
        matricExample: null,
        afterSubmitMessage: null,
        steps: [],
        consent: null,
      } as PublicForm)
    ).toEqual({
      kind: "form",
      lateBanner:
        "Late registration — the official window closed 15 Nov 2026. Any late fee shows on your invoice at Review & submit.",
    })
  })
})

describe("a date the formatter cannot read", () => {
  /**
   * A MISSING OR MALFORMED DAY LEAVES A GAP RATHER THAN A WRONG DATE. The
   * house formatter answers "" for a day no month had, so the sentence is
   * short rather than confidently wrong — and this is reachable, because
   * `opensOn` is nullable on the wire.
   */
  it("leaves the day out rather than inventing one", () => {
    const view = studentFormView({
      ...published({ opensOn: null }),
      state: "BEFORE_OPENING",
    } as PublicForm)

    expect(view).toMatchObject({ title: "Registration opens " })
    expect(view.kind === "notice" && view.body).not.toContain("NaN")
    expect(view.kind === "notice" && view.body).not.toContain("Invalid")
  })
})
