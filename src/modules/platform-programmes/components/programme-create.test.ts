import { describe, expect, it } from "vitest"

import type { ConsoleDepartment, Programme } from "../types"

import {
  CREATE_FOOTNOTE,
  DEGREE_AWARDS,
  MIN_CREDIT_UNITS_NOTE,
  createDraftIsReady,
  createRefusal,
  createdToast,
  degreeAwardOptions,
  emptyProgrammeDraft,
  normaliseProgrammeCode,
  suggestedMinCreditUnits,
} from "./programme-create"

/**
 * B108 ruling 1 — the create dialog B107 held on three undrawn required
 * fields.
 */
const departments: ConsoleDepartment[] = [
  {
    id: 11,
    name: "Microbiology",
    code: "MCB",
    facultyName: "Science",
    isActive: true,
  },
]

const existing = [
  { id: 1, name: "B.Sc. Microbiology", code: "MCB" },
  { id: 2, name: "  Public Law  ", code: "PBL-2" },
] as Programme[]

const ready = () => ({
  ...emptyProgrammeDraft(),
  name: "B.Sc. Biochemistry",
  code: "BCH-101",
  degreeType: "B.Sc.",
  departmentId: 11,
})

describe("the degree-awarded options", () => {
  /**
   * THE KEYS, NOT THE WORDS — the one place the canvas is wrong as DATA.
   * `programmes.js:6` keys its map by "Degree" etc., but `programCategory` is
   * validated `Rule::in(Program::CATEGORIES)`, which holds the four
   * SCREAMING_SNAKE values. A faithful lift would 422 on every create.
   */
  it("is keyed on the stored category values", () => {
    expect(Object.keys(DEGREE_AWARDS).sort()).toEqual([
      "CERTIFICATE",
      "DEGREE",
      "DIPLOMA",
      "POSTGRADUATE",
      "SECONDARY_SCHOOL",
    ])
  })

  it("offers no option under a category's display label", () => {
    expect(degreeAwardOptions("Degree")).toEqual([])
    expect(degreeAwardOptions("Secondary school")).toEqual([])
  })

  it("offers the ruled degrees for a degree programme", () => {
    expect(degreeAwardOptions("DEGREE")).toEqual([
      "B.Sc.",
      "B.A.",
      "B.Eng.",
      "B.Ed.",
      "LL.B.",
      "MBBS",
      "B.N.Sc.",
    ])
  })

  it("offers the postgraduate list, which shares no member with the degree one", () => {
    expect(degreeAwardOptions("POSTGRADUATE")).toEqual([
      "M.Sc.",
      "M.A.",
      "MBA",
      "M.Ed.",
      "PGD",
      "Ph.D.",
    ])
    expect(
      degreeAwardOptions("POSTGRADUATE").some((d) =>
        degreeAwardOptions("DEGREE").includes(d)
      )
    ).toBe(false)
  })

  it("offers the two certificate awards and the one secondary award", () => {
    expect(degreeAwardOptions("CERTIFICATE")).toEqual([
      "Certificate",
      "Diploma certificate",
    ])
    expect(degreeAwardOptions("SECONDARY_SCHOOL")).toEqual(["SSCE"])
  })

  /**
   * B160 §6's two long forms, and the PAIR is the assertion.
   *
   * CERTIFICATE offers "Diploma certificate" and DIPLOMA offers "National
   * Diploma (ND)" — two different vocabularies whose words nearly collide, so
   * asserting DIPLOMA alone would not catch it being wired to the certificate
   * list. Both are pinned together.
   */
  it("offers the two diploma awards, which are not the certificate one", () => {
    expect(degreeAwardOptions("DIPLOMA")).toEqual([
      "National Diploma (ND)",
      "Higher National Diploma (HND)",
    ])
    expect(degreeAwardOptions("DIPLOMA")).not.toContain("Diploma certificate")
  })

  /**
   * `programCategory` is `sometimes` server-side, so a stored programme can
   * carry a category this surface has never mapped. Falling back to the degree
   * list would invent a vocabulary for it.
   */
  it("offers nothing for a category it does not know", () => {
    expect(degreeAwardOptions("APPRENTICESHIP")).toEqual([])
    expect(degreeAwardOptions("")).toEqual([])
  })

  it("keeps every award inside the column's 30 characters", () => {
    for (const awards of Object.values(DEGREE_AWARDS)) {
      for (const award of awards) {
        expect(award.length).toBeLessThanOrEqual(30)
      }
    }
  })
})

describe("the code control", () => {
  it("uppercases what is typed", () => {
    expect(normaliseProgrammeCode("bch-101")).toBe("BCH-101")
  })

  it("drops everything but letters, digits and the hyphen", () => {
    expect(normaliseProgrammeCode("b c/h_1.0 1!")).toBe("BCH101")
  })

  it("keeps the hyphen, which the ruling admits", () => {
    expect(normaliseProgrammeCode("bsc-bch")).toBe("BSC-BCH")
  })

  /** `max:20` is the server's rule, so the control cannot exceed it. */
  it("stops at twenty characters", () => {
    expect(normaliseProgrammeCode("A".repeat(40))).toHaveLength(20)
  })

  it("leaves nothing to trim, which is why the duplicate check does not", () => {
    expect(normaliseProgrammeCode("  bch  ")).toBe("BCH")
  })
})

describe("the credit-units prefill", () => {
  it("suggests thirty a year", () => {
    expect(suggestedMinCreditUnits(4)).toBe(120)
    expect(suggestedMinCreditUnits(6)).toBe(180)
    expect(suggestedMinCreditUnits(1)).toBe(30)
  })

  it("starts a fresh draft at the suggestion for its duration", () => {
    const draft = emptyProgrammeDraft()

    expect(draft.durationYears).toBe(4)
    expect(draft.minCreditUnits).toBe("120")
    expect(draft.minTouched).toBe(false)
  })

  /** The stored value, not the word — a fresh draft must be postable. */
  it("starts on the stored category value", () => {
    expect(emptyProgrammeDraft().programCategory).toBe("DEGREE")
  })

  it("holds the ruling's note", () => {
    expect(MIN_CREDIT_UNITS_NOTE).toBe(
      "Suggested: 30 a year. Change it to match the senate-approved curriculum."
    )
  })
})

describe("the refusal order", () => {
  it("names the missing departments before anything else", () => {
    expect(createRefusal(ready(), existing, [], "Kano Poly")).toBe(
      "No departments set up for Kano Poly yet. Add them under Faculties & departments, then choose one here."
    )
  })

  it("asks for a name second", () => {
    expect(
      createRefusal({ ...ready(), name: "  " }, existing, departments, "KP")
    ).toBe("Enter the programme's name.")
  })

  it("refuses a duplicate name third", () => {
    expect(
      createRefusal(
        { ...ready(), name: "B.Sc. Microbiology" },
        existing,
        departments,
        "KP"
      )
    ).toBe("Another programme has this name.")
  })

  /**
   * THE COLUMN'S COLLATION IS CASE-INSENSITIVE and the unique-key migration
   * records that. A case-sensitive check here would pass a name the server
   * then refuses, which is a round trip ending in a different sentence.
   */
  it("treats a differently-cased name as the same name", () => {
    expect(
      createRefusal(
        { ...ready(), name: "b.sc. MICROBIOLOGY" },
        existing,
        departments,
        "KP"
      )
    ).toBe("Another programme has this name.")
  })

  it("treats a surrounding space as the same name, on both sides", () => {
    expect(
      createRefusal(
        { ...ready(), name: "  Public Law  " },
        existing,
        departments,
        "KP"
      )
    ).toBe("Another programme has this name.")

    expect(
      createRefusal(
        { ...ready(), name: "Public Law" },
        existing,
        departments,
        "KP"
      )
    ).toBe("Another programme has this name.")
  })

  it("asks for a code fourth", () => {
    expect(
      createRefusal({ ...ready(), code: "" }, existing, departments, "KP")
    ).toBe("Enter a programme code.")
  })

  it("refuses a duplicate code fifth", () => {
    expect(
      createRefusal({ ...ready(), code: "MCB" }, existing, departments, "KP")
    ).toBe("Another programme uses this code.")
  })

  it("asks for the degree awarded sixth", () => {
    expect(
      createRefusal({ ...ready(), degreeType: "" }, existing, departments, "KP")
    ).toBe("Choose the degree awarded.")
  })

  it("asks for a department seventh", () => {
    expect(
      createRefusal(
        { ...ready(), departmentId: null },
        existing,
        departments,
        "KP"
      )
    ).toBe("Choose a department.")
  })

  it("asks for the credit units eighth", () => {
    expect(
      createRefusal(
        { ...ready(), minCreditUnits: "" },
        existing,
        departments,
        "KP"
      )
    ).toBe("Enter the minimum credit units — 0 or more.")
  })

  /**
   * THE ORDER IS THE SPECIFICATION, not a detail: the dialog shows ONE line,
   * so an operator fixing the fourth problem must not be told about the
   * eighth. Every field is empty here, and only the first sentence appears.
   */
  it("says only the first thing wrong when everything is", () => {
    const empty = {
      ...emptyProgrammeDraft(),
      minCreditUnits: "",
      name: "",
      code: "",
      degreeType: "",
      departmentId: null,
    }

    expect(createRefusal(empty, existing, departments, "KP")).toBe(
      "Enter the programme's name."
    )
  })

  it("accepts nothing wrong", () => {
    expect(createRefusal(ready(), existing, departments, "KP")).toBeNull()
  })

  /** Zero credit units is a figure, not an absence. */
  it("accepts zero credit units", () => {
    expect(
      createRefusal(
        { ...ready(), minCreditUnits: "0" },
        existing,
        departments,
        "KP"
      )
    ).toBeNull()
  })
})

describe("the Create draft button", () => {
  it("is ready when the five named fields are set", () => {
    expect(createDraftIsReady(ready())).toBe(true)
  })

  it("is not ready while any of the five is missing", () => {
    expect(createDraftIsReady({ ...ready(), name: " " })).toBe(false)
    expect(createDraftIsReady({ ...ready(), code: "" })).toBe(false)
    expect(createDraftIsReady({ ...ready(), degreeType: "" })).toBe(false)
    expect(createDraftIsReady({ ...ready(), departmentId: null })).toBe(false)
    expect(createDraftIsReady({ ...ready(), minCreditUnits: "" })).toBe(false)
  })

  /**
   * IT IS NOT THE REFUSAL'S CONDITION RESTATED, which is the point of
   * asserting it: a duplicate name still colours the button, and pressing it
   * is how the operator learns why. Deriving readiness from `createRefusal`
   * would grey the button and leave that sentence unreachable.
   */
  it("stays ready on a duplicate, so the refusal can be reached", () => {
    const clash = { ...ready(), name: "B.Sc. Microbiology" }

    expect(createDraftIsReady(clash)).toBe(true)
    expect(createRefusal(clash, existing, departments, "KP")).toBe(
      "Another programme has this name."
    )
  })

  it("stays ready at zero credit units", () => {
    expect(createDraftIsReady({ ...ready(), minCreditUnits: "0" })).toBe(true)
  })
})

describe("what the dialog says afterwards", () => {
  it("reports the draft, trimmed, with a full stop", () => {
    expect(createdToast("  B.Sc. Biochemistry  ")).toBe(
      "B.Sc. Biochemistry created as a draft."
    )
  })

  it("says what comes next", () => {
    expect(CREATE_FOOTNOTE).toBe(
      "Created as a draft. Courses and a coordinator come next."
    )
  })
})
