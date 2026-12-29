import { describe, expect, it } from "vitest"

import {
  type RenderableField,
  calendarControl,
  isCalendarFed,
  renderOptions,
} from "@/modules/registration-form/components/field-renderer"
import {
  calendarOptionsNote,
  optionsMode,
} from "@/modules/registration-form/components/field-attributes"

/**
 * A SELECT FED BY THE ACADEMIC CALENDAR — B223 §4.
 *
 * B219 §26 forbids a year-embedded option ("2026/2027 · first semester"), and
 * a select with no options cannot be published — which is what made §26 a
 * deadlock rather than a copy problem. §4's way out: the options come from the
 * school's own calendar.
 *
 * The cases below pin the two things a build can get wrong invisibly: what the
 * option's VALUE is, and what the registrar is told.
 */

function field(over: Partial<RenderableField> = {}): RenderableField {
  return {
    id: 12,
    position: 1,
    type: "select",
    label: "When do you want to start?",
    help: "The semesters of the session you're applying for.",
    required: true,
    locked: null,
    condition: null,
    ...over,
  }
}

describe("a calendar-fed select", () => {
  /**
   * THE VALUE IS THE ID, THE LABEL IS THE NAME.
   *
   * §4: "Applications store the semester, not its name." A build that used the
   * name as the option value would orphan every application the moment a
   * registrar fixed a typo in a semester — and would pass any test that only
   * checked the applicant sees the right words.
   */
  it("offers the semester ids, and shows their names", () => {
    const drawn = calendarControl(field(), [
      { id: 41, name: "First semester" },
      { id: 42, name: "Second semester" },
    ])

    expect(renderOptions(drawn.field)).toEqual(["41", "42"])
    expect(drawn.labels).toEqual({
      "41": "First semester",
      "42": "Second semester",
    })
  })

  /**
   * THE ORDER IS THE SERVER'S, not re-sorted here. The server orders by
   * `start_date`, so a client that sorted by name would put "First" after
   * "Second" for a school that names them "Harmattan" and "Rain".
   */
  it("keeps the order the server sent", () => {
    const drawn = calendarControl(field(), [
      { id: 42, name: "Rain semester" },
      { id: 41, name: "Harmattan semester" },
    ])

    expect(renderOptions(drawn.field)).toEqual(["42", "41"])
  })

  /**
   * AN EMPTY OR ABSENT CALENDAR DRAWS NO OPTIONS — and invents none.
   *
   * A placeholder option would let an applicant submit a semester that does
   * not exist. The builder's own panel is what tells the registrar their
   * calendar is empty.
   */
  it("draws no options when the calendar is empty, and none when it is absent", () => {
    expect(renderOptions(calendarControl(field(), []).field)).toEqual([])
    expect(renderOptions(calendarControl(field(), undefined).field)).toEqual([])
  })

  /**
   * AND IT DISCARDS WHATEVER THE FIELD CARRIED.
   *
   * This is the half §26 is about: a field that still held year-embedded
   * options from before the ruling must not show them. A build that fell back
   * to `field.options` on an empty calendar would ship exactly what §26
   * forbids, and only on the schools whose calendar is not yet entered.
   */
  it("never falls back to options the field used to carry", () => {
    const stale = field({
      options: ["2026/2027 · first semester", "2026/2027 · second semester"],
    })

    expect(renderOptions(calendarControl(stale, []).field)).toEqual([])
    expect(
      renderOptions(calendarControl(stale, [{ id: 41, name: "First" }]).field)
    ).toEqual(["41"])
  })

  it("recognises only the calendar source", () => {
    expect(isCalendarFed(field({ source: "semesters" }))).toBe(true)
    expect(isCalendarFed(field())).toBe(false)
    expect(isCalendarFed(field({ source: "timetables" }))).toBe(false)
  })
})

describe("the builder's panel for a calendar-fed select", () => {
  /**
   * ITS OWN MODE, ahead of pinned and editable.
   *
   * Falling into "pinned" would send a registrar to Fees & contract, where
   * semesters are not edited; falling into "editable" would let them type
   * options the server ignores.
   */
  it("takes its own options mode", () => {
    const row = { takesOptions: true } as never

    /*
      THE BUILDER'S FIELD IS A DIFFERENT TYPE from the renderer's: it carries
      the locked badge, reason and `optionsPinned` that the applicant's copy
      has no use for. Built here rather than cast, so a change to either type
      surfaces as a compile error instead of a silent `as`.
    */
    const builderField = (source: string | null) => ({
      id: 12,
      position: 1,
      type: "select",
      label: "When do you want to start?",
      help: null,
      required: true,
      locked: null,
      lockedBadge: null,
      lockedReason: null,
      optionsPinned: false,
      source,
      condition: null,
    })

    expect(optionsMode(builderField("semesters"), row)).toBe("calendar")
    expect(optionsMode(builderField(null), row)).toBe("editable")
  })

  /**
   * THE "RIGHT NOW" NAMES THE SEMESTERS, which is the useful half: a registrar
   * reading only "options come from the calendar" cannot tell whether the
   * calendar has any.
   */
  it("names the school and the semesters it would show", () => {
    const note = calendarOptionsNote("ABU", [
      "First semester",
      "Second semester",
    ])

    expect(note).toContain("ABU's academic calendar")
    expect(note).toContain("Right now: First semester, Second semester.")
    expect(note).toContain("Applications store the semester, not its name.")
  })

  /**
   * AND IT STILL READS WITH NO CALENDAR, using the canvas's own fallback pair
   * rather than trailing off after "Right now: ".
   */
  it("still reads when the calendar is empty", () => {
    const note = calendarOptionsNote("ABU", [])

    expect(note).toContain("Right now: First semester, Second semester.")
    expect(note).not.toContain("Right now: .")
  })
})
