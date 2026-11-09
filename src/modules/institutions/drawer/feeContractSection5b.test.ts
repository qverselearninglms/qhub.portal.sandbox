import { describe, expect, it } from "vitest"

import {
  DRAWN_AMOUNT_LABELS,
  EXTRA_YEAR_CHIPS,
  EXTRA_YEAR_DEFAULT,
  SECTION_5B_HEADING,
  SECTION_5B_SUB,
  extraYearAmountLabel,
  extraYearAmountShown,
  extraYearNote,
} from "@/modules/institutions/drawer/feeContractSection5b"

/**
 * §5b · EXTRA-YEAR STUDENTS — B174's card, as renumbered and ruled by
 * B175 §2 and §3.
 *
 * Two things here are worth a case of their own:
 *
 *  - THE NUMBER. B174 drew this as "7 · Extra-year students" and B175 §2
 *    renumbered it to 5b, leaving §7 its own number. A card that shipped as 7
 *    would collide with the section that still is 7, and nothing on the screen
 *    would say which was which.
 *  - THE `unit` NOTE. B174's canvas promised "Charged on the courses they
 *    register: units × the rate. Raised once registration is approved" —
 *    behaviour that does not exist, because the charge waits on an adviser's
 *    approval of the course list. §3 replaced the sentence. A bursar reading
 *    the old one would believe the charge works.
 */
describe("the 5b card's heading", () => {
  it("carries B175 §2's number and not B174's", () => {
    expect(SECTION_5B_HEADING).toBe("5b · EXTRA-YEAR STUDENTS")

    /*
     * THE PAIR THAT CARRIES THE RENUMBERING: §7 keeps its number, so a 5b
     * that had shipped as 7 would collide with it. Asserting the new string
     * alone would not say that.
     */
    expect(SECTION_5B_HEADING).not.toContain("7 ·")
  })

  it("draws the canvas's sentence under it", () => {
    expect(SECTION_5B_SUB).toBe(
      "Students past their programme's final year who still owe courses."
    )
  })
})

describe("the four options", () => {
  it("are the drawn four, in the drawn order, with the drawn labels", () => {
    /*
     * THE ORDER IS PART OF IT: the card draws the chips in this sequence
     * (`xyChips`, :493), and reordering them moves the buttons under a
     * bursar's cursor.
     */
    expect(EXTRA_YEAR_CHIPS.map((chip) => chip.value)).toEqual([
      "full",
      "unit",
      "flat",
      "none",
    ])

    expect(EXTRA_YEAR_CHIPS.map((chip) => chip.label)).toEqual([
      "Full fee",
      "Per credit unit",
      "Reduced flat fee",
      "Not charged",
    ])
  })

  it("defaults to the one that charges what everybody else pays", () => {
    expect(EXTRA_YEAR_DEFAULT).toBe("full")
  })
})

describe("the amount input", () => {
  it("is drawn for the two options that take a figure and no others", () => {
    expect(extraYearAmountShown("unit")).toBe(true)
    expect(extraYearAmountShown("flat")).toBe(true)

    /*
     * AND NOT FOR THE OTHER TWO — the half that makes the condition a
     * condition. `extraYearAmountMinor` is KEPT when the option moves away
     * from these two (the API does not clear it), so a card that always drew
     * the input would show a bursar a per-unit rate on a fee that is not
     * charged per unit.
     */
    expect(extraYearAmountShown("full")).toBe(false)
    expect(extraYearAmountShown("none")).toBe(false)
  })

  it("labels the figure without the glyph the Money primitive supplies", () => {
    expect(extraYearAmountLabel("unit")).toBe("per credit unit")
    expect(extraYearAmountLabel("flat")).toBe("flat")

    /*
     * THE CANVAS'S LITERALS ARE KEPT BESIDE THEM so the two can be held
     * against each other: `Money` renders ₦ between the label and the input,
     * so passing the drawn string through would print it twice.
     */
    expect(DRAWN_AMOUNT_LABELS.unit).toBe("₦ per credit unit")
    expect(DRAWN_AMOUNT_LABELS.flat).toBe("₦ flat")
    expect(extraYearAmountLabel("unit")).not.toContain("₦")
  })
})

describe("the note under the chips", () => {
  it("is B175 §3's sentence for per-unit, and not B174's withdrawn promise", () => {
    const note = extraYearNote("unit", "Tuition")

    expect(note).toBe(
      "Per-unit pricing is charged once course approval exists. Until then extra-year students pay the full fee."
    )

    /*
     * BOTH HALVES. The new words are there AND the withdrawn promise is gone
     * — a note that still said "raised once registration is approved" would
     * tell a bursar the charge works, which is exactly what §3 corrected.
     */
    expect(note).not.toContain("Raised once registration is approved")
    expect(note).not.toContain("units × the rate")
  })

  it("names the fee in the other three, lowercased as the canvas does", () => {
    expect(extraYearNote("full", "Tuition")).toBe(
      "An extra-year student pays tuition in full, like everyone else."
    )
    expect(extraYearNote("flat", "Tuition")).toBe(
      "One flat amount for the session, whatever they register."
    )
    expect(extraYearNote("none", "Access Fee")).toBe(
      "Extra-year students aren't charged access fee."
    )
  })

  it("reads an unrecognised stored option as the default rather than drawing nothing", () => {
    /*
     * The API refuses an unknown option on the way IN, so this cannot arrive
     * from a write this console made — but a row stored before the API
     * guarded the column can hold anything, and a card with no chip selected
     * and no note reads as a rendering fault rather than as a fact.
     *
     * THE FALLBACK DIRECTION MATTERS: the option that charges what every
     * other student pays, which is where `FeeExtraYearPricing` falls back too.
     */
    expect(extraYearNote("whatever", "Tuition")).toBe(
      "An extra-year student pays tuition in full, like everyone else."
    )
    expect(extraYearAmountShown("whatever")).toBe(false)
    expect(extraYearNote(null, "Tuition")).toContain("in full")
  })
})
