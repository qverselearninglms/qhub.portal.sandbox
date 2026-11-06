import { describe, expect, it } from "vitest"

import type { Answer, RenderableField } from "./field-renderer"
import {
  degreeAbbreviation,
  isProgrammeField,
  noOpenProgrammes,
  openProgrammes,
  programmeControl,
  programmeOptionLabel,
  type ProgrammeFacets,
} from "./programme-control"

/**
 * THE PROGRAMME QUESTION'S FOUR RULES — `Registration Form.dc.html:224`,
 * `:230-231` and `:240`, built by B167 §4.
 *
 * The field had no control at all: `controlKind()` answered `unsupported`, so
 * every newly seeded form silently omitted the one question that creates the
 * student record. These are the rules that decide what it draws.
 */

const field = (over: Partial<RenderableField> = {}): RenderableField => ({
  id: 9,
  position: 3,
  type: "programme",
  label: "Programme",
  help: null,
  required: true,
  locked: "programme",
  options: [],
  condition: null,
  ...over,
})

const FACULTY = field({
  id: 1,
  type: "select",
  label: "Faculty",
  locked: "faculty",
})
const PTYPE = field({
  id: 2,
  type: "select",
  label: "Programme type",
  locked: "ptype",
})

const THREE = [
  "B.Sc. Microbiology",
  "B.Sc. Computer Science",
  "Certificate in Education",
]

const FACETS: ProgrammeFacets = {
  "B.Sc. Microbiology": { faculty: "Science", type: "Degree" },
  "B.Sc. Computer Science": { faculty: "Science", type: "Degree" },
  "Certificate in Education": { faculty: "Education", type: "Certificate" },
}

const answers = (pairs: Array<[number, Answer]>) =>
  new Map<number, Answer>(pairs)

describe("which programmes the select offers, :230", () => {
  /*
   * NEITHER FILTER ANSWERED YET — every open programme. This is the state a
   * student is in before they reach the faculty question, and the state they
   * stay in on a form that asks neither.
   */
  it("offers every open programme while nothing narrows it", () => {
    expect(openProgrammes(THREE, FACETS, "", "")).toEqual(THREE)
  })

  it("narrows to the chosen faculty", () => {
    expect(openProgrammes(THREE, FACETS, "Science", "")).toEqual([
      "B.Sc. Microbiology",
      "B.Sc. Computer Science",
    ])
  })

  /*
   * AND BY PROGRAMME TYPE, which is the filter the builder's own footnote
   * left out before B167 §4 re-worded it. `programmes.js:33` applies both.
   */
  it("narrows by programme type as well", () => {
    expect(openProgrammes(THREE, FACETS, "", "Certificate")).toEqual([
      "Certificate in Education",
    ])
  })

  /*
   * BOTH AT ONCE, AND THEY INTERSECT. Asserting each alone would pass against
   * an implementation that used whichever filter it saw last.
   */
  it("applies both together", () => {
    expect(openProgrammes(THREE, FACETS, "Science", "Certificate")).toEqual([])
    expect(openProgrammes(THREE, FACETS, "Science", "Degree")).toEqual([
      "B.Sc. Microbiology",
      "B.Sc. Computer Science",
    ])
  })

  /*
   * A PROGRAMME WITH NO FACULTY DROPS OUT once a faculty is answered — which
   * is `null === "Science"` in the drawn line, not a bug imported from it.
   *
   * IT IS A LIVE CASE, not a hypothetical. A programme's faculty is derived
   * through `department->faculty`, `department_id` is nullable, and
   * `DEFERRED_BACKLOG.md` §S8.9c keeps open the school wizard's missing
   * department picker. The pair below is the point: it is offered while
   * nothing narrows the list, and gone once a faculty is named.
   */
  it("drops a programme with no faculty once a faculty is chosen", () => {
    const facets: ProgrammeFacets = {
      ...FACETS,
      Floating: { faculty: null, type: "Degree" },
    }
    const four = [...THREE, "Floating"]

    expect(openProgrammes(four, facets, "", "")).toContain("Floating")
    expect(openProgrammes(four, facets, "Science", "")).not.toContain(
      "Floating"
    )
  })

  /*
   * A NAME WITH NO FACET AT ALL IS KEPT — the old-snapshot case. The server
   * answers `{}` for a version published before the facets existed, and
   * dropping those names would empty the list of a form that works today.
   */
  it("keeps a programme the facets say nothing about", () => {
    expect(openProgrammes(THREE, {}, "Science", "Degree")).toEqual(THREE)
  })
})

describe("what an option is called, :240", () => {
  /*
   * THE DEGREE MOVES TO THE END, so a list of one school's programmes reads
   * as its subjects rather than as a column of "B.Sc." repeated.
   */
  it("puts the degree after the subject", () => {
    expect(programmeOptionLabel("B.Sc. Microbiology")).toBe(
      "Microbiology · B.Sc."
    )
  })

  it("leaves a name with no degree in it alone", () => {
    expect(programmeOptionLabel("Certificate in Education")).toBe(
      "Certificate in Education"
    )
  })

  /*
   * THE REGEXP IS THE CANVAS'S. A capitalised run ending in a full stop,
   * followed by a space — so "Certificate" does not match for want of the
   * stop, and a lower-case start does not match at all.
   */
  it("reads the degree the way the canvas does", () => {
    expect(degreeAbbreviation("B.Sc. Microbiology")).toBe("B.Sc.")
    expect(degreeAbbreviation("M.Eng. Civil")).toBe("M.Eng.")
    expect(degreeAbbreviation("Certificate in Education")).toBeNull()
    expect(degreeAbbreviation("b.sc. Microbiology")).toBeNull()
  })

  /*
   * A DEGREE THAT IS NOT A PREFIX IS APPENDED, which is `:240`'s else branch
   * (`pr.name.indexOf(dt) === 0 ? … : pr.name + " · " + dt`).
   */
  it("appends a degree that does not start the name", () => {
    expect(programmeOptionLabel("B.A. in B.A. Studies")).toBe(
      "in B.A. Studies · B.A."
    )
  })
})

describe("the field the renderer is handed, :231", () => {
  /*
   * NO OPEN PROGRAMMES AT ALL — the field becomes a NOTE carrying `:224`'s
   * sentence, and stops being required, because there is nothing to answer.
   */
  it("becomes the note when the school has opened nothing", () => {
    const out = programmeControl({
      field: field({ options: [] }),
      fields: [FACULTY, PTYPE],
      answers: answers([]),
      facets: {},
      short: "KASU",
      slug: "kasu",
    })

    expect(out.field.type).toBe("note")
    expect(out.field.label).toBe(
      "KASU hasn't opened any programmes for registration yet. " +
        "Check back later, or contact the registry."
    )
    expect(out.field.required).toBe(false)
    expect(out.labels).toBeNull()
  })

  /*
   * AND AN EMPTIED FILTER IS NOT THAT NOTE. `:224` asks the UNFILTERED list,
   * so a student whose faculty happens to run none of the school's open
   * programmes gets an empty select — not a sentence telling them the school
   * has opened nothing, which would be false.
   *
   * THIS IS THE CASE A `progList.length === 0` TEST GETS WRONG, and it is the
   * reason the note's condition is the raw options rather than the filtered
   * ones.
   */
  it("shows an empty select, not the note, when the filter empties the list", () => {
    const out = programmeControl({
      field: field({ options: THREE }),
      fields: [FACULTY, PTYPE],
      answers: answers([[FACULTY.id, "Law"]]),
      facets: FACETS,
      short: "KASU",
      slug: "kasu",
    })

    expect(out.field.type).toBe("select")
    expect(out.field.options).toEqual([])
    expect(out.field.label).toBe("Programme")
  })

  it("becomes a select over the filtered list, with the drawn labels", () => {
    const out = programmeControl({
      field: field({ options: THREE }),
      fields: [FACULTY, PTYPE],
      answers: answers([[FACULTY.id, "Science"]]),
      facets: FACETS,
      short: "KASU",
      slug: "kasu",
    })

    expect(out.field.type).toBe("select")
    expect(out.field.options).toEqual([
      "B.Sc. Microbiology",
      "B.Sc. Computer Science",
    ])
    expect(out.labels).toEqual({
      "B.Sc. Microbiology": "Microbiology · B.Sc.",
      "B.Sc. Computer Science": "Computer Science · B.Sc.",
    })
  })

  /*
   * THE OPTION'S VALUE IS THE RAW NAME. `:240` maps to `{ v: o, label: lb }`,
   * and the server resolves on `LOWER(TRIM(name))` — a label submitted in its
   * place resolves to no programme and refuses the registration, which is the
   * expensive half of getting this wrong.
   */
  it("keeps the raw name as the value whatever the label says", () => {
    const out = programmeControl({
      field: field({ options: ["B.Sc. Microbiology"] }),
      fields: [],
      answers: answers([]),
      facets: FACETS,
      short: "KASU",
      slug: "kasu",
    })

    expect(out.field.options).toEqual(["B.Sc. Microbiology"])
    expect(out.labels?.["B.Sc. Microbiology"]).toBe("Microbiology · B.Sc.")
  })

  /*
   * A HELD ANSWER THAT HAS LEFT THE LIST IS REPORTED STALE, and one still in
   * it is not. The pair is the assertion: `stale: true` for everything would
   * blank a choice the student had just made.
   */
  it("reports a held answer that the filter has excluded", () => {
    const base = {
      field: field({ options: THREE }),
      fields: [FACULTY, PTYPE],
      facets: FACETS,
      short: "KASU",
      slug: "kasu",
    }

    expect(
      programmeControl({
        ...base,
        answers: answers([
          [FACULTY.id, "Education"],
          [9, "B.Sc. Microbiology"],
        ]),
      }).stale
    ).toBe(true)

    expect(
      programmeControl({
        ...base,
        answers: answers([
          [FACULTY.id, "Science"],
          [9, "B.Sc. Microbiology"],
        ]),
      }).stale
    ).toBe(false)
  })

  it("reports nothing stale when nothing is answered", () => {
    expect(
      programmeControl({
        field: field({ options: THREE }),
        fields: [FACULTY, PTYPE],
        answers: answers([]),
        facets: FACETS,
        short: "KASU",
        slug: "kasu",
      }).stale
    ).toBe(false)
  })

  /*
   * THE FACULTY AND TYPE ANSWERS ARE FOUND BY THEIR LOCKED KEY, ACROSS EVERY
   * STEP. Faculty is usually a step before programme, so a lookup limited to
   * the current step's fields would read "" and never filter — the control
   * would look built and do nothing.
   */
  it("reads the two filters off whichever step they sit on", () => {
    const out = programmeControl({
      field: field({ options: THREE }),
      fields: [PTYPE, FACULTY],
      answers: answers([
        [FACULTY.id, "Education"],
        [PTYPE.id, "Certificate"],
      ]),
      facets: FACETS,
      short: "KASU",
      slug: "kasu",
    })

    expect(out.field.options).toEqual(["Certificate in Education"])
  })

  /*
   * A FORM WITH NO FACULTY QUESTION filters on nothing and offers the lot,
   * rather than treating the missing field as an answer of "".
   */
  it("offers every programme when the form asks no faculty", () => {
    expect(
      programmeControl({
        field: field({ options: THREE }),
        fields: [],
        answers: answers([]),
        facets: FACETS,
        short: "KASU",
        slug: "kasu",
      }).field.options
    ).toEqual(THREE)
  })
})

describe("the no-open-programmes sentence, :224", () => {
  it("names the school by its short name", () => {
    expect(noOpenProgrammes("KASU", "kasu")).toBe(
      "KASU hasn't opened any programmes for registration yet. " +
        "Check back later, or contact the registry."
    )
  })

  /*
   * AND FALLS BACK TO THE SLUG UPPER-CASED, which is the canvas's own
   * `(form.short || slug.toUpperCase())`. A blank short name would otherwise
   * open the sentence with a space.
   */
  it("falls back to the slug upper-cased", () => {
    expect(noOpenProgrammes("", "kasu")).toMatch(/^KASU hasn't/)
    expect(noOpenProgrammes("   ", "kasu")).toMatch(/^KASU hasn't/)
  })
})

describe("which field this is", () => {
  it("is the programme field by type or by locked key", () => {
    expect(isProgrammeField(field())).toBe(true)
    expect(
      isProgrammeField(field({ type: "select", locked: "programme" }))
    ).toBe(true)
    expect(isProgrammeField(field({ type: "programme", locked: null }))).toBe(
      true
    )
  })

  /*
   * AND NOTHING ELSE IS. The faculty field is the one that matters: it is a
   * locked select sitting right beside the programme question, and a loose
   * test would rewrite it into a programme list.
   */
  it("is not the faculty, the programme type or an ordinary select", () => {
    expect(isProgrammeField(FACULTY)).toBe(false)
    expect(isProgrammeField(PTYPE)).toBe(false)
    expect(isProgrammeField(field({ type: "select", locked: null }))).toBe(
      false
    )
  })
})
