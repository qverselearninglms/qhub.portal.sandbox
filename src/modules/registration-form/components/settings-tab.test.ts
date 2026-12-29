import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { NIGERIAN_STATES } from "@/modules/registration-form/fixed-answers"
import {
  DATE_ERROR,
  FEES_NOTE,
  FEES_PRICED_ON_REVIEW,
  NOT_CLEARABLE,
  dateError,
  indigeneOptions,
  lateNote,
  matricNote,
  matricPatternToSend,
  settingsToggles,
} from "@/modules/registration-form/components/settings-tab"
import type { RegistrationSettings } from "@/modules/registration-form/types"

/**
 * THE SETTINGS TAB'S VIEW MODEL — S9A.6.
 *
 * THE DATE FIXTURES CARRY REAL ORDERED PAIRS, and the nulls matter as much as
 * the dates: both columns are nullable and `null <= null` is TRUE in
 * JavaScript, so a new form with no window set is the one fixture that tells a
 * guarded comparison from the canvas's bare one.
 */
const settings = (over: Partial<RegistrationSettings> = {}) =>
  ({
    session: "2026/2027",
    opensOn: "2026-10-01",
    closesOn: "2026-11-15",
    lateUntil: null,
    matricPattern: "KASU/YYYY/NNNNN",
    matricExample: "KASU/2026/10234",
    admissionCheck: true,
    oneSubmissionPerMatric: true,
    indigeneState: "Kaduna",
    afterSubmitMessage: "Your registration is in.",
    ...over,
  }) as RegistrationSettings

describe("dateError", () => {
  it("says nothing while the window is in order", () => {
    expect(dateError(settings())).toBeNull()
  })

  it("objects when the closing date is before the opening date", () => {
    expect(dateError(settings({ closesOn: "2026-09-01" }))).toBe(DATE_ERROR)
  })

  it("objects when the two dates are the same", () => {
    /* The canvas's test is `<=`, not `<` — a window that opens and closes on
     * one day is refused. */
    expect(dateError(settings({ closesOn: "2026-10-01" }))).toBe(DATE_ERROR)
  })

  /**
   * THE FIXTURE THE BARE COMPARISON FAILS ON. `null <= null` is true, so
   * lifting the canvas's test literally would draw the error on every form
   * that has not had its window set — which is the state a form starts in.
   */
  it("says nothing on a form with no dates set at all", () => {
    expect(dateError(settings({ opensOn: null, closesOn: null }))).toBeNull()
  })

  it("says nothing with only one of the two set", () => {
    expect(dateError(settings({ opensOn: null }))).toBeNull()
    expect(dateError(settings({ closesOn: null }))).toBeNull()
  })

  it("says nothing with no settings at all", () => {
    expect(dateError(undefined)).toBeNull()
  })
})

describe("lateNote", () => {
  it("says the form closes on the closing date when empty", () => {
    expect(lateNote(settings({ lateUntil: null }))).toEqual({
      text: "Empty — the form closes on the closing date.",
      refusing: false,
    })
  })

  it("treats an empty string as empty too", () => {
    /* `ConvertEmptyStringsToNull` makes the wire value null, but a cleared
     * input reaches this as "" before the read lands. */
    expect(lateNote(settings({ lateUntil: "" })).refusing).toBe(false)
  })

  it("refuses a date on or before the closing date", () => {
    expect(lateNote(settings({ lateUntil: "2026-11-01" }))).toEqual({
      text: "Must be after the closing date.",
      refusing: true,
    })
    expect(lateNote(settings({ lateUntil: "2026-11-15" })).refusing).toBe(true)
  })

  it("explains the late fees when the date is after closing", () => {
    expect(lateNote(settings({ lateUntil: "2026-12-01" }))).toEqual({
      text: "Open until then. Each fee's own late fee applies after the closing date.",
      refusing: false,
    })
  })

  it("is the only refusing state of the three", () => {
    /* Three distinct sentences, one of them --neg — the asymmetry is what the
     * tone is for. */
    const states = [
      lateNote(settings({ lateUntil: null })),
      lateNote(settings({ lateUntil: "2026-11-01" })),
      lateNote(settings({ lateUntil: "2026-12-01" })),
    ]

    expect(new Set(states.map((s) => s.text)).size).toBe(3)
    expect(states.filter((s) => s.refusing)).toHaveLength(1)
  })

  it("does not refuse a late date on a form with no closing date", () => {
    expect(
      lateNote(settings({ closesOn: null, lateUntil: "2026-12-01" })).refusing
    ).toBe(false)
  })
})

describe("matricNote", () => {
  it("quotes the example the SERVER derived, not one it recomputed", () => {
    /* `matricExample` is a served field — "derived from the pattern at read
     * time, never stored" — and the student validator reads the same rule. */
    expect(matricNote("KASU/2026/10234")).toBe(
      "YYYY = admission year, NNNNN = serial number. Example a student would type: KASU/2026/10234"
    )
  })

  it("explains both placeholders", () => {
    const said = matricNote("X")

    expect(said).toContain("YYYY = admission year")
    expect(said).toContain("NNNNN = serial number")
  })
})

describe("matricPatternToSend", () => {
  it("upper-cases, as the canvas's own input does", () => {
    expect(matricPatternToSend("kasu/yyyy/nnnnn")).toBe("KASU/YYYY/NNNNN")
  })

  it("leaves an already-upper pattern alone", () => {
    expect(matricPatternToSend("KASU/YYYY/NNNNN")).toBe("KASU/YYYY/NNNNN")
  })
})

describe("settingsToggles", () => {
  it("offers the two switches in the canvas's order", () => {
    expect(settingsToggles(settings()).map((t) => t.label)).toEqual([
      "Check against the admission list",
      "One registration per matric number",
    ])
  })

  /**
   * THE LONG KEY IS THE WIRE'S. The canvas's settings object calls it
   * `oneSubmission`; the column, the snapshot and the PATCH rule all say
   * `oneSubmissionPerMatric`, and every settings rule is `sometimes` — so the
   * short name would be a 200 with nothing written.
   */
  it("keys the second switch as the API names it", () => {
    expect(settingsToggles(settings()).map((t) => t.key)).toEqual([
      "admissionCheck",
      "oneSubmissionPerMatric",
    ])
  })

  it("reads each switch's own served value", () => {
    /* The two differ, so a toggle reading the wrong key is visible. */
    const got = settingsToggles(
      settings({ admissionCheck: true, oneSubmissionPerMatric: false })
    )

    expect(got[0]?.on).toBe(true)
    expect(got[1]?.on).toBe(false)
  })

  it("states the consequence under each", () => {
    const got = settingsToggles(settings())

    expect(got[0]?.sub).toContain("refused with a contact message")
    expect(got[1]?.sub).toContain("pointed to the registry")
  })

  it("is off with no settings at all", () => {
    expect(settingsToggles(undefined).every((t) => !t.on)).toBe(true)
  })
})

describe("indigeneOptions", () => {
  it("offers one fewer than the answer list", () => {
    expect(indigeneOptions()).toHaveLength(NIGERIAN_STATES.length - 1)
  })

  it("leaves out Outside Nigeria, which no school is indigenous to", () => {
    /* The server does not enforce this — `indigeneState` is `string|max:60`
     * with no Rule::in — so the dropdown is the whole restriction. */
    expect(NIGERIAN_STATES).toContain("Outside Nigeria")
    expect(indigeneOptions()).not.toContain("Outside Nigeria")
  })

  it("keeps the states themselves, in the canvas's order", () => {
    expect(indigeneOptions()[0]).toBe("Abia")
    expect(indigeneOptions().at(-1)).toBe("Zamfara")
  })
})

describe("the card copy that ships without its data", () => {
  it("says where the fees are actually set", () => {
    expect(FEES_NOTE).toContain("Set in Fees & contract, not here.")
    expect(FEES_NOTE).toContain("After the registration form")
  })

  it("names the three boxes a clear would 422", () => {
    /* Each is `['sometimes', 'string', …]` with no `nullable`, and an emptied
     * box arrives as null. */
    expect([...NOT_CLEARABLE]).toEqual([
      "session",
      "matricPattern",
      "afterSubmitMessage",
    ])
    expect([...NOT_CLEARABLE]).not.toContain("lateUntil")
  })
})

/**
 * B222 §9 — the registrar's Fees on submit card names the fees and prices none
 * of them.
 */
describe("B222 §9 — the fees card names, and does not price", () => {
  const drawn = readFileSync(
    join(__dirname, "SettingsTab.tsx"),
    "utf8"
  ).replace(/\/\*[\s\S]*?\*\//g, "")

  it("writes B222's line above the names", () => {
    expect(FEES_PRICED_ON_REVIEW).toBe(
      "Raised on submit, each priced for the student on their Review step:"
    )
  })

  /*
   * NO CONTRACT LINE AND NO AMOUNT COLUMN. B222 took `se.contractLine` and the
   * amount span out of the builder canvas; a card that still drew either would
   * be quoting a price for a student the registrar has not got.
   *
   * Comments are stripped first, because the docblock above the block quotes
   * the very thing being asserted absent.
   */
  it("draws neither a contract line nor an amount", () => {
    expect(drawn).not.toContain("contractLine")
    expect(drawn).not.toContain("l.amt")
    expect(drawn).not.toMatch(/feesOnSubmit[\s\S]{0,400}Geist Mono/)
  })

  it("draws the served names", () => {
    expect(drawn).toContain("feesOnSubmit")
    expect(drawn).toContain("FEES_PRICED_ON_REVIEW")
  })

  /*
   * NOTHING AT ALL WHEN NOTHING IS NAMED. A school that raises no fee on
   * submit is a real state, and the sentence would promise pricing on a step
   * that prices nothing.
   */
  it("draws nothing when no fee is raised on submit", () => {
    expect(drawn).toMatch(/\(settings\?\.feesOnSubmit \?\? \[\]\)\.length > 0/)
  })

  /*
   * THE KEY IS OPTIONAL ON THE TYPE. A version published before it existed has
   * no entry, and a required field would make every such read a type error
   * while `?? []` is the only non-crashing reading at runtime.
   */
  it("treats a version published before the key as naming none", () => {
    const types = readFileSync(
      join(__dirname, "..", "types", "index.ts"),
      "utf8"
    )

    expect(types).toContain("feesOnSubmit?: string[]")
  })
})
