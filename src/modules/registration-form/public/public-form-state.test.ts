import { describe, expect, it } from "vitest"

import { studentFormView } from "@/modules/registration-form/public/public-form-state"
import type {
  PublicBrand,
  PublicFormBeforeOpening,
  PublicFormClosed,
  PublicFormOpen,
  PublicOpenSettings,
  PublicSettings,
} from "@/modules/registration-form/public/types"

/**
 * WHAT A STUDENT ARRIVING AT THE FORM IS TOLD — S9B.2.
 *
 * EVERY EXPECTED STRING HERE IS THE CANVAS'S, taken from
 * `Registration Form.dc.html:209`, `:212`, `:214` and `:269`, with the dates
 * through the house formatter. Where this file asserts a sentence the canvas
 * does NOT draw, it says so and says why.
 *
 * ===================================================================
 * EVERY FIXTURE IS TYPED, AND NOT CAST
 * ===================================================================
 * An earlier version built one loose object and wrote `as PublicForm` at each
 * call site. That cast is what let three wrong-shape fixtures through: the
 * brand carried `intro` where the server sends `welcome`, it carried no help
 * address where the server sends `helpEmail`, and the three open-only settings
 * sat at the top level where the server nests them under `settings`. The
 * fixtures agreed with the mistake, so the suite was green and the student
 * form would have read `undefined` three times over.
 *
 * So these builders return the exact union members and the compiler checks
 * them. It caught all three the moment the types were corrected.
 */

const BRAND: PublicBrand = {
  color: "#7A1F2B",
  logo: "registration-form-logos/kasu/abc.png",
  logoUrl: "http://localhost:8000/storage/registration-form-logos/kasu/abc.png",
  title: "Registration 2026/2027",
  welcome: "It takes about ten minutes.",
  helpEmail: "admissions@kasu.edu.ng",
}

const SETTINGS: PublicSettings = {
  session: "2026/2027",
  opensOn: "2026-10-01",
  closesOn: "2026-11-15",
  lateUntil: null,
}

/** The three the server adds only once the form is open. */
const OPEN_SETTINGS: PublicOpenSettings = {
  ...SETTINGS,
  matricPattern: "KASU/YYYY/NNNNN",
  matricExample: "KASU/2026/10234",
  afterSubmitMessage: null,
}

const PUBLISHED = {
  version: 2,
  school: "Kaduna State University",
  short: "KASU",
  late: false,
  footer: "Powered by Qverse Technologies",
} as const

const beforeOpening = (
  over: Partial<PublicSettings> = {},
  brand: PublicBrand | null = BRAND
): PublicFormBeforeOpening => ({
  ...PUBLISHED,
  state: "BEFORE_OPENING",
  brand,
  settings: { ...SETTINGS, ...over },
})

const closed = (
  over: Partial<PublicSettings> = {},
  brand: PublicBrand | null = BRAND
): PublicFormClosed => ({
  ...PUBLISHED,
  state: "CLOSED",
  brand,
  settings: { ...SETTINGS, ...over },
})

const open = (late = false): PublicFormOpen => ({
  ...PUBLISHED,
  late,
  state: "OPEN",
  brand: BRAND,
  settings: OPEN_SETTINGS,
  steps: [],
  consent: null,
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
   * IT CANNOT CARRY A HEADER, and the asymmetry is the server's: it refuses to
   * serve branding for an unpublished form, because that would put an
   * unpublished edit at a public address. So there is nothing to draw a header
   * from here, and there is on a published form that has a brand map.
   */
  it("is the one published-nothing card, and carries no header", () => {
    expect(view.kind === "notice" && view.branded).toBe(false)

    for (const form of [beforeOpening(), closed()]) {
      expect(studentFormView(form)).toMatchObject({ branded: true })
    }
  })

  /**
   * AND A PUBLISHED FORM WITH NO BRAND MAP CANNOT EITHER. `publicBrand()`
   * answers null for a snapshot whose `brand` is not an array, so `branded` is
   * a fact about the payload rather than a constant per state — this is the
   * case that fails if it goes back to being `true`.
   */
  it("withholds the header from a published form that has no branding", () => {
    expect(studentFormView(beforeOpening({}, null))).toMatchObject({
      branded: false,
    })
    expect(studentFormView(closed({}, null))).toMatchObject({ branded: false })
  })
})

describe("the window has not opened", () => {
  it("names the opening day and the closing day", () => {
    expect(studentFormView(beforeOpening())).toEqual({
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
      studentFormView(beforeOpening({ lateUntil: "2026-11-30" }))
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
      studentFormView(beforeOpening({ lateUntil: "2026-11-01" }))
    ).toMatchObject({
      body: "Come back from 1 Oct 2026. It closes 15 Nov 2026.",
    })
  })
})

describe("the window has closed", () => {
  it("names the day it closed", () => {
    expect(studentFormView(closed())).toMatchObject({
      kind: "notice",
      title: "Registration closed on 15 Nov 2026",
      branded: true,
    })
  })

  /**
   * AND PRINTS THE REGISTRY'S ADDRESS, which is the canvas's own clause at
   * `:214` — "contact " + B.contact + ".". It is served as `brand.helpEmail`.
   *
   * THIS TEST REPLACES ONE THAT ASSERTED THE OPPOSITE. The old version checked
   * that the brand fixture had no key called `contact` and concluded the
   * address was not on the wire — but the fixture was mine, and a fixture
   * missing a key I invented cannot prove the server omits the thing. The
   * server serves it under a different name.
   */
  it("prints the registry's help address", () => {
    expect(studentFormView(closed())).toMatchObject({
      body: "Late registration goes through the registry — contact admissions@kasu.edu.ng.",
    })
  })

  /**
   * AND DROPS THE CLAUSE WHEN THERE IS NO ADDRESS, rather than ending the
   * sentence "contact ." — a state the canvas does not draw, reachable from a
   * school that never filled the field in and from a version with no brand map
   * at all.
   */
  it("says nothing it has no address for", () => {
    for (const form of [
      closed({}, { ...BRAND, helpEmail: null }),
      closed({}, null),
    ]) {
      const view = studentFormView(form)

      expect(view).toMatchObject({
        body: "Late registration goes through the registry.",
      })
      expect(view.kind === "notice" && view.body).not.toContain("contact .")
    }
  })
})

describe("the form is open", () => {
  it("draws the form and no banner", () => {
    expect(studentFormView(open())).toEqual({ kind: "form", lateBanner: null })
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
    expect(studentFormView(open(true))).toEqual({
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
    const view = studentFormView(beforeOpening({ opensOn: null }))

    expect(view).toMatchObject({ title: "Registration opens " })
    expect(view.kind === "notice" && view.body).not.toContain("NaN")
    expect(view.kind === "notice" && view.body).not.toContain("Invalid")
  })
})

/**
 * B209 §5 · WHAT AN APPLICANT IS TOLD INSTEAD.
 *
 * ⚠ THE CLOSED CARD IS THE ONE THAT MATTERS. "Late registration goes through
 * the registry" sends an applicant to the wrong desk, for a late window their
 * form does not have — an apply form has no late registration at all. The
 * titles are the smaller half of the same ruling.
 */
describe("B209 · an application's notices", () => {
  const applying = <T extends { kind?: string }>(form: T): T => ({
    ...form,
    kind: "apply",
  })

  it("says applications open, not registration", () => {
    expect(studentFormView(applying(beforeOpening()))).toMatchObject({
      title: "Applications open 1 Oct 2026",
    })
  })

  it("says applications closed, not registration", () => {
    expect(studentFormView(applying(closed()))).toMatchObject({
      title: "Applications closed on 15 Nov 2026",
    })
  })

  it("sends a late applicant to the admissions office", () => {
    expect(studentFormView(applying(closed()))).toMatchObject({
      body: "Contact the admissions office — admissions@kasu.edu.ng.",
    })
  })

  /** No address means no clause, the same way the registry sentence drops it. */
  it("drops the address when the school filled none in", () => {
    expect(studentFormView(applying(closed({}, null)))).toMatchObject({
      body: "Contact the admissions office.",
    })
  })

  /** A register form keeps every sentence it had. */
  it("leaves a registration's notices alone", () => {
    expect(studentFormView(beforeOpening())).toMatchObject({
      title: "Registration opens 1 Oct 2026",
    })

    expect(studentFormView(closed())).toMatchObject({
      title: "Registration closed on 15 Nov 2026",
      body: "Late registration goes through the registry — contact admissions@kasu.edu.ng.",
    })
  })
})
