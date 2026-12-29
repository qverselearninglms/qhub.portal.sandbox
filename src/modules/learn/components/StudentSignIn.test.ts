import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import { STUDENT_MATRIC_PLACEHOLDER } from "@/modules/learn/components/StudentSignIn"

/**
 * The student sign-in card belongs to whichever institution served it.
 *
 * The matric field used to hint "UNILAG/2023/41207" — the canvas's seed value
 * (SA:65) — on every tenant, so a student at any other school was shown
 * another school's name and a numbering format that is not theirs. There is no
 * tenant setting that says how an institution numbers its students (GET
 * /tenant/public serves name, short name, lettermark, staff email domain and
 * link host), so the honest placeholder is the one with no institution in it,
 * exactly as the staff card's email placeholder falls back when no domain rule
 * is set.
 */

const SOURCE = readFileSync(
  path.join(process.cwd(), "src/modules/learn/components/StudentSignIn.tsx"),
  "utf8"
)

/**
 * The card with its commentary taken out. The comments quote the seed value
 * they replaced — which is the point of them — so the "nothing seeded is left"
 * check has to read the code alone.
 */
const CODE = SOURCE.split("\n")
  .filter((line) => !/^\s*(\/\/|\/\*|\*)/.test(line))
  .join("\n")

describe("the matric placeholder", () => {
  it("names no institution", () => {
    expect(STUDENT_MATRIC_PLACEHOLDER).not.toMatch(/unilag/i)
  })

  it("offers no invented number — no year, no serial, no separator", () => {
    // An example rebuilt from the lettermark would still make up the shape:
    // "UL/2023/41207" asserts a format nobody on this tenant agreed to.
    expect(STUDENT_MATRIC_PLACEHOLDER).not.toMatch(/\d/)
    expect(STUDENT_MATRIC_PLACEHOLDER).not.toContain("/")
  })

  it("says what the field wants, in the field's own words", () => {
    // The card's own sub-line: "Your matric number and portal password."
    expect(STUDENT_MATRIC_PLACEHOLDER.toLowerCase()).toContain("matric number")
    expect(SOURCE).toContain("Your matric number and portal password.")
  })

  /*
   * B219 §34, confirmed by B222 §3.2: "The institution portal" becomes "the
   * school portal" as a product NAME, not only as a word — "One word,
   * everywhere a school reads it."
   *
   * LOWER CASE, as the ruling writes it. It is the portal's name in a
   * sentence, not a trademark.
   *
   * PINNED HERE BECAUSE THE SWEEP MISSED THIS LINE ONCE. A previous pass
   * recorded that the product name "occurred exactly once" and changed the
   * instance on the student Assessments screen; this card and the staff card
   * were both left saying "institution portal" for another two bundles.
   */
  it("sends staff to the school portal, not the institution portal", () => {
    // WRAP-INDEPENDENT, because prettier owns the line breaks inside JSX text
    // and moved this very sentence's break when the change was committed. The
    // drawn sentence is the ruled thing; where it wraps is the formatter's.
    const drawn = SOURCE.replace(/\s+/g, " ")

    expect(drawn).toContain("Staff sign in on the school portal.")
    expect(drawn).not.toMatch(/institution portal/i)
  })

  it("takes the shape the staff card's fallback already has", () => {
    // "you@your school's domain" — the field's own vocabulary, no school in it.
    expect(STAFF_EMAIL_PLACEHOLDER_FALLBACK).not.toMatch(/unilag/i)
    expect(STAFF_EMAIL_PLACEHOLDER_FALLBACK).not.toMatch(/\d/)
  })
})

describe("the card", () => {
  it("draws the matric field from the constant, not a literal", () => {
    expect(CODE).toContain("placeholder={STUDENT_MATRIC_PLACEHOLDER}")
  })

  it("holds no seeded institution anywhere", () => {
    expect(CODE).not.toContain("UNILAG/2023/41207")
    expect(CODE).not.toMatch(/unilag/i)
  })

  it("still hides the password behind the drawn dots", () => {
    // Untouched by this change: the one placeholder that is not identity.
    expect(CODE).toContain('placeholder="••••••••"')
  })
})
