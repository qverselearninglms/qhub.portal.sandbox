import { describe, expect, it } from "vitest"

import {
  NO_PROGRAMMES_BY_STATUS,
  PROGRAMME_CATEGORY_LABELS,
  PROGRAMME_CHIP_STATUSES,
  PROGRAMME_STATUS_TONE,
  filterProgrammes,
  programmeCategoryLabel,
  programmeCategoryOptions,
  programmeStatusChips,
  programmeSubLine,
} from "@/modules/platform-programmes/components/programme-list"
import { PROGRAMME_CATEGORIES } from "@/modules/platform-programmes/types"
import type { Programme } from "@/modules/platform-programmes/types"
import { PROGRAMME_STATUSES } from "@/modules/platform-programmes/types"

const aProgramme = (over: Partial<Programme> = {}): Programme =>
  ({
    id: 1,
    name: "B.Sc. Microbiology",
    code: "MCB",
    status: "OPEN",
    departmentId: 4,
    departmentName: "Microbiology",
    facultyName: "Science",
    academicUnitId: null,
    degreeType: "BSC",
    programCategory: "DEGREE",
    durationYears: 4,
    isCohortBased: false,
    studyMode: "FULL_TIME",
    deliveryMode: "REGULAR",
    accreditationStatus: "ACCREDITED",
    intakeCapacity: 120,
    intakeSessionName: "2026/2027",
    levels: [],
    coordinatorUserId: 9,
    coordinatorName: "Prof. Ibrahim Garba",
    minCreditUnits: 120,
    description: null,
    admissionRequirements: null,
    isActive: true,
    canOpenAdmission: true,
    admissionBlockReason: null,
    gradingSchemeId: null,
    certificateTemplateId: null,
    createdAt: null,
    updatedAt: null,
    ...over,
  }) as Programme

describe("the programme type labels", () => {
  /**
   * EVERY CATEGORY, because the server publishes the key and never the label,
   * so an unmapped category prints a SHOUTED CONSTANT into a sentence-case
   * line.
   *
   * THE COUNT IS DERIVED AND NO LONGER A LITERAL. It was `toHaveLength(4)`,
   * and B160 §6's fifth category reddened it — correctly, but it is the kind
   * of literal that is updated to the new total and then stops meaning
   * anything. Comparing the two structures' sizes is what the test is
   * actually for: the ordered list and the label map have to agree, because a
   * key in one and not the other gives either an option labelled with a
   * shouted constant or a label nobody can choose, and the docblock on
   * `programmeCategoryOptions` says neither shows up as a type error.
   */
  it("labels every category the server can send", () => {
    expect(programmeCategoryLabel("DEGREE")).toBe("Degree")
    expect(programmeCategoryLabel("POSTGRADUATE")).toBe("Postgraduate")
    expect(programmeCategoryLabel("CERTIFICATE")).toBe("Certificate")
    expect(programmeCategoryLabel("DIPLOMA")).toBe("Diploma")
    expect(programmeCategoryLabel("SECONDARY_SCHOOL")).toBe("Secondary school")
    expect(Object.keys(PROGRAMME_CATEGORY_LABELS)).toHaveLength(
      PROGRAMME_CATEGORIES.length
    )
  })

  /**
   * AND NOT program-setup's, which disagrees on two of the four. If someone
   * later "unifies" the two maps, this fails and names which copy is which.
   */
  it("uses the canvas's labels, not the wizard's", () => {
    expect(programmeCategoryLabel("DEGREE")).not.toBe("Degree (Undergraduate)")
    expect(programmeCategoryLabel("SECONDARY_SCHOOL")).not.toBe(
      "Secondary School"
    )
  })

  /**
   * THE ORDERED LIST AND THE LABEL MAP MUST AGREE, in both directions.
   *
   * The select's order comes from PROGRAMME_CATEGORIES and its words from
   * PROGRAMME_CATEGORY_LABELS. A key in one and not the other gives either an
   * option labelled with a shouted constant or a label nobody can choose, and
   * neither shows up as a type error.
   */
  it("offers every category exactly once, in the drawn order", () => {
    expect(programmeCategoryOptions()).toEqual([
      { value: "DEGREE", label: "Degree" },
      { value: "POSTGRADUATE", label: "Postgraduate" },
      { value: "CERTIFICATE", label: "Certificate" },
      // Fourth, per B160 §6 and the canvas's TYPES list.
      { value: "DIPLOMA", label: "Diploma" },
      { value: "SECONDARY_SCHOOL", label: "Secondary school" },
    ])
  })

  it("labels every ordered key without falling back", () => {
    for (const option of programmeCategoryOptions()) {
      expect(option.label).not.toBe(option.value)
    }
  })

  /**
   * An unknown key prints itself rather than "undefined".
   *
   * THE EXAMPLE USED TO BE "DIPLOMA", chosen because B93 §7 had retired it.
   * B160 §6 re-adds it, so it now has a label and can no longer stand for an
   * unmapped key — leaving it here would have asserted the fallback against a
   * key that no longer takes it, which passes while testing nothing.
   * "FOUNDATION" is the hypothetical fifth type the server-side guard's own
   * docblock uses (`WhatAProgrammeTypeIsCalledTest`).
   */
  it("falls back to the key it was handed", () => {
    expect(programmeCategoryLabel("FOUNDATION")).toBe("FOUNDATION")
  })

  /** And DIPLOMA is no longer unmapped, which is the other half of that. */
  it("labels DIPLOMA rather than falling back to it", () => {
    expect(programmeCategoryLabel("DIPLOMA")).toBe("Diploma")
  })
})

describe("the row's sub-line", () => {
  it("reads type · faculty · duration", () => {
    expect(programmeSubLine(aProgramme())).toBe("Degree · Science · 4 yrs")
  })

  /**
   * THE ONE THAT MATTERS. Every programme the institution's own wizard created
   * has a null faculty, because the wizard renders no department control — so
   * this is the COMMON case in production, not an edge. Joining blindly would
   * print "Degree ·  · 4 yrs".
   */
  it("drops a null faculty instead of printing a doubled separator", () => {
    const line = programmeSubLine(aProgramme({ facultyName: null }))

    expect(line).toBe("Degree · 4 yrs")
    expect(line).not.toContain(" ·  · ")
  })

  /** A whitespace-only faculty is the same case; the API has no trim on it. */
  it("drops a blank faculty too", () => {
    expect(programmeSubLine(aProgramme({ facultyName: "   " }))).toBe(
      "Degree · 4 yrs"
    )
  })

  /** One year is singular — the canvas pluralises, and a 1-year programme is real. */
  it("says 1 yr, not 1 yrs", () => {
    expect(programmeSubLine(aProgramme({ durationYears: 1 }))).toBe(
      "Degree · Science · 1 yr"
    )
  })

  it("pluralises from two years up", () => {
    expect(programmeSubLine(aProgramme({ durationYears: 2 }))).toContain(
      "2 yrs"
    )
    expect(programmeSubLine(aProgramme({ durationYears: 6 }))).toContain(
      "6 yrs"
    )
  })
})

describe("the status chips", () => {
  const counts = { DRAFT: 3, APPROVED: 1, OPEN: 2, CLOSED: 0, ARCHIVED: 0 }

  /**
   * B144 §G9's six: "All · Draft · Pending · Open · Closed · Archived."
   *
   * TWO CHANGES FROM THE FOUR THIS ASSERTED. The sixth chip arrives — B107
   * ruling 11 had added ARCHIVED to the lifecycle and said nothing about the
   * chips, so the row deliberately kept four and the omission was recorded
   * rather than guessed at — and `APPROVED` reads **Pending**, which the
   * derived label ("Approved") got wrong because the enum is not the word.
   */
  it("draws All first, then §G9's five statuses in order", () => {
    const chips = programmeStatusChips(counts, 6, "ALL")

    expect(chips.map((c) => c.label)).toEqual([
      "All · 6",
      "Draft · 3",
      "Pending · 1",
      "Open · 2",
      "Closed · 0",
      "Archived · 0",
    ])
  })

  /**
   * THE ONE LABEL THAT IS NOT THE ENUM, asserted on its own because it is the
   * one a derived recipe would get wrong again: a programme that has been
   * approved is waiting to be opened, which is what a registrar scanning the
   * row is looking for.
   */
  it("calls the approved chip Pending, never Approved", () => {
    const labels = programmeStatusChips(counts, 6, "ALL").map((c) => c.label)

    expect(labels).toContain("Pending · 1")
    expect(labels.join(" ")).not.toContain("Approved")
  })

  /**
   * A ZERO IS STILL A CHIP. Hiding it would move every other chip the moment a
   * programme changed status, and the server sends the zero deliberately.
   */
  it("keeps a status whose count is zero", () => {
    const chips = programmeStatusChips(counts, 6, "ALL")

    expect(chips.find((c) => c.key === "CLOSED")?.label).toBe("Closed · 0")

    /*
     * ALL PLUS EVERY STATUS, which B144 §G9 settled. This used to assert the
     * opposite and said why: ruling 11 added ARCHIVED to the lifecycle and
     * said nothing about the chips, so mapping the full const would have put
     * a sixth chip on screen as a side effect of a type change. §G9 asks for
     * the sixth chip, so the narrowing is gone — and an archived programme is
     * no longer reachable only through "All".
     */
    expect(chips).toHaveLength(PROGRAMME_CHIP_STATUSES.length + 1)
    expect(chips.map((c) => c.key)).toContain("ARCHIVED")
    expect(chips.find((c) => c.key === "ARCHIVED")?.label).toBe("Archived · 0")
  })

  /** Exactly one chip is active, and it is the one asked for. */
  it("marks only the active chip", () => {
    const chips = programmeStatusChips(counts, 6, "OPEN")

    expect(chips.filter((c) => c.active).map((c) => c.key)).toEqual(["OPEN"])
  })

  /** The total is the caller's, not a sum of the counts — the server sends both. */
  it("prints the total it was given", () => {
    expect(programmeStatusChips(counts, 99, "ALL")[0]?.label).toBe("All · 99")
  })
})

describe("the search and chip filter, together", () => {
  const rows = [
    aProgramme({ id: 1, name: "B.Sc. Microbiology", status: "OPEN" }),
    aProgramme({
      id: 2,
      name: "B.Eng. Civil Engineering",
      status: "APPROVED",
      departmentName: "Civil Engineering",
      facultyName: "Engineering",
    }),
    aProgramme({
      id: 3,
      name: "Certificate in Education",
      status: "DRAFT",
      departmentName: "Educational Foundations",
      facultyName: "Education",
    }),
  ]

  it("passes everything through with no query and ALL", () => {
    expect(filterProgrammes(rows, "", "ALL")).toHaveLength(3)
  })

  it("narrows to one status", () => {
    expect(filterProgrammes(rows, "", "DRAFT").map((p) => p.id)).toEqual([3])
  })

  it("matches on the name, case-insensitively", () => {
    expect(filterProgrammes(rows, "microbio", "ALL").map((p) => p.id)).toEqual([
      1,
    ])
  })

  /** The haystack is name + department + faculty (`:172`), not name alone. */
  it("matches on the department", () => {
    expect(
      filterProgrammes(rows, "foundations", "ALL").map((p) => p.id)
    ).toEqual([3])
  })

  it("matches on the faculty", () => {
    expect(
      filterProgrammes(rows, "engineering", "ALL").map((p) => p.id)
    ).toEqual([2])
  })

  /**
   * BOTH NARROW AT ONCE, which is the case a single-filter implementation
   * passes by accident: "engineering" alone finds row 2, and DRAFT alone finds
   * row 3, so a filter that honoured only one would answer a non-empty list.
   */
  it("applies the chip and the query together", () => {
    expect(filterProgrammes(rows, "engineering", "DRAFT")).toEqual([])
    expect(
      filterProgrammes(rows, "engineering", "APPROVED").map((p) => p.id)
    ).toEqual([2])
  })

  /** A null department or faculty must not throw, and must not match "null". */
  it("survives a null department and faculty", () => {
    const bare = [
      aProgramme({ id: 7, departmentName: null, facultyName: null }),
    ]

    expect(filterProgrammes(bare, "", "ALL")).toHaveLength(1)
    expect(filterProgrammes(bare, "null", "ALL")).toEqual([])
  })

  /** A query of only spaces is not a query. */
  it("treats a whitespace query as empty", () => {
    expect(filterProgrammes(rows, "   ", "ALL")).toHaveLength(3)
  })
})

describe("the status tones", () => {
  it("tones every status the server can send", () => {
    for (const status of PROGRAMME_STATUSES) {
      expect(PROGRAMME_STATUS_TONE[status]).toBeDefined()
    }
  })

  /** APPROVED and OPEN are the pair that must read apart (`:166`). */
  it("keeps approved and open visually distinct", () => {
    expect(PROGRAMME_STATUS_TONE.APPROVED).not.toEqual(
      PROGRAMME_STATUS_TONE.OPEN
    )
  })

  /**
   * AND SO ARE ARCHIVED AND CLOSED, which is the harder pair.
   *
   * Both are "not enrolling" and CLOSED already uses the quietest text token on
   * `--panel`, so the obvious way to add ARCHIVED is to give it the same tone —
   * and a mutation doing exactly that survived until this test existed. B107
   * ruling 11 says "quiet grey on a TRANSPARENT ground": the ground is what
   * separates them, so an archived programme reads as withdrawn from the set
   * rather than as another state inside it.
   */
  it("keeps archived and closed visually distinct", () => {
    expect(PROGRAMME_STATUS_TONE.ARCHIVED).not.toEqual(
      PROGRAMME_STATUS_TONE.CLOSED
    )
    expect(PROGRAMME_STATUS_TONE.ARCHIVED.background).toBe("transparent")
  })

  /**
   * THE ZERO-MAP CARRIES EVERY STATUS, which is the one thing the derived form
   * buys over four spelled-out keys.
   *
   * A mutation replacing it with a hardcoded four survives every other test
   * here, and honestly so: the only consumer is the chip row's fallback, the
   * row draws four chips, and each reads `byStatus[status] ?? 0` — so a missing
   * ARCHIVED entry is unobservable today. What it protects is the next status:
   * the moment a chip or a count reads one, a hardcoded map answers
   * `undefined` where this answers 0. That contract is what is asserted, rather
   * than a behaviour nothing exercises yet.
   */
  it("holds a zero for every status, not just the drawn ones", () => {
    expect(Object.keys(NO_PROGRAMMES_BY_STATUS)).toHaveLength(
      PROGRAMME_STATUSES.length
    )

    for (const status of PROGRAMME_STATUSES) {
      expect(NO_PROGRAMMES_BY_STATUS[status]).toBe(0)
    }
  })

  /** Every status the type knows has a tone, including the fifth. */
  it("tones all five", () => {
    expect(Object.keys(PROGRAMME_STATUS_TONE)).toHaveLength(
      PROGRAMME_STATUSES.length
    )
  })
})
