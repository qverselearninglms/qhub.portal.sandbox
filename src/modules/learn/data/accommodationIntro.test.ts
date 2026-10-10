import { describe, expect, it } from "vitest"

import {
  applyIntro,
  GENDER_CHECK_F,
  INTRO_STEPS,
} from "@/modules/learn/data/accommodationIntro"
import type {
  WireMyCycle,
  WireMyCycleRead,
  WireMyHall,
} from "@/services/myAccommodationApi"

const iso = (y: number, m: number, d: number) =>
  new Date(y, m, d, 12).toISOString()

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "open",
  applicationsOpen: true,
  appOpenAt: iso(2026, 9, 1),
  appCloseAt: iso(2026, 9, 17),
  allocDate: iso(2026, 9, 19),
  checkinFrom: iso(2026, 9, 26),
  checkinTo: iso(2026, 10, 1),
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: { medical: true, union: false },
  claimableGroups: ["medical"],
  levelEligible: true,
  ...over,
})

const read = (
  overCycle: Partial<WireMyCycle> = {},
  student: Partial<WireMyCycleRead["student"]> = {}
): WireMyCycleRead => ({
  cycle: cycle(overCycle),
  student: {
    matric: "UNILAG/2023/41207",
    level: "300L",
    gender: "F",
    ...student,
  },
})

/** Moremi as the catalogue serves it, priced. */
const moremi: WireMyHall = {
  id: 1,
  code: "MOR",
  name: "Moremi Hall",
  roomType: "std4",
  roomTypeLabel: "Standard · 4 per room",
  bedsPerRoom: 4,
  fee: { minor: 12_000_000, display: "₦120,000" },
  vacantBeds: 48,
}

/** Kofo Ademola as the catalogue serves it when the cycle prices no ens2. */
const unpriced: WireMyHall = {
  id: 3,
  code: "KOF",
  name: "Kofo Ademola Hall",
  roomType: "ens2",
  roomTypeLabel: "En-suite · 2 per room",
  bedsPerRoom: 2,
  fee: null,
  vacantBeds: 2,
}

/**
 * The model, with the null case ruled out so a binding can be read directly.
 *
 * `applyIntro` answers null for exactly one input — a null cycle — which has
 * its own test; everywhere else a null here is the failure, not a branch.
 */
function model(
  overCycle: Partial<WireMyCycle> = {},
  student: Partial<WireMyCycleRead["student"]> = {},
  halls: WireMyHall[] = []
) {
  const built = applyIntro(read(overCycle, student), halls)

  if (built === null) throw new Error("applyIntro answered null")

  return built
}

describe("applyIntro", () => {
  it("draws the canvas's title and sub-line", () => {
    const built = model()

    expect(built.title).toBe("Apply for a bed — 2026/2027")
    expect(built.sub).toBe(
      "Applications close 17 Oct 2026 · allocation runs 19 Oct 2026 · check-in 26 Oct – 1 Nov 2026"
    )
  })

  /** `cycle: null` is a state the API serves; the canvas draws no card for it. */
  it("answers null when the registry has made no cycle", () => {
    expect(applyIntro({ cycle: null, student: read().student }, [])).toBeNull()
  })

  it("withholds the title when the cycle carries no session name", () => {
    expect(model({ session: null }).title).toBeNull()
  })

  /** All three dates or none of the line — never a sub-line with a hole. */
  it("withholds the whole sub-line when one date is missing", () => {
    expect(model({ allocDate: null }).sub).toBeNull()
    expect(model({ appCloseAt: null }).sub).toBeNull()
    expect(model({ checkinTo: null }).sub).toBeNull()
  })

  describe("the check list", () => {
    it("draws the eligible wording with the student's own level", () => {
      const checks = model().checks

      expect(checks[0]).toEqual({
        mark: "✓",
        tone: "var(--accent)",
        text: "300L is eligible this cycle",
      })
    })

    it("draws the ineligible wording and the ✕ in var(--neg)", () => {
      const checks = model({ levelEligible: false }, { level: "200L" }).checks

      expect(checks[0]).toEqual({
        mark: "✕",
        tone: "var(--neg)",
        text: "200L isn't eligible this cycle",
      })
    })

    /** The sentence opens with the level, so there is no sentence without it. */
    it("withholds the eligibility row when no level is served", () => {
      const checks = model({}, { level: null }).checks

      expect(checks.map((c) => c.text)).toEqual([GENDER_CHECK_F])
    })

    it("draws the women's-halls row for a student the record says is F", () => {
      const checks = model().checks

      expect(checks.map((c) => c.text)).toEqual([
        "300L is eligible this cycle",
        "Women's halls — read from your student record",
      ])
    })

    /**
     * THE GAP, ASSERTED. `student.gender` is served as "M" too and the canvas
     * draws no male wording anywhere, so the row is withheld — and the test
     * names the string that must not appear, not just the row count, so a
     * future pluralisation of the women's copy fails here.
     */
    it("withholds the gender row for M and for no gender", () => {
      for (const gender of ["M", null]) {
        const checks = model({}, { gender }).checks

        expect(checks.map((c) => c.text)).toEqual([
          "300L is eligible this cycle",
        ])
        expect(JSON.stringify(checks)).not.toContain("halls")
      }
    })

    /**
     * The canvas's third row is hardcoded `true` against no served fact, so it
     * is reported and never drawn: a student with arrears must not be told that
     * nothing blocks their registration.
     */
    it("never draws the outstanding-fees row", () => {
      const built = model({}, {}, [moremi])

      expect(JSON.stringify(built)).not.toContain("outstanding fees")
      expect(built.checks).toHaveLength(2)
    })
  })

  describe("how it works", () => {
    it("draws the three literals and the dated fourth", () => {
      const steps = model().steps

      expect(steps).toEqual([
        "Rank up to three halls",
        "Claim a priority group if one applies",
        "Name a roommate if you both want to share",
        "Get an offer on 19 Oct 2026 — pay within 72 hours to keep it",
      ])
    })

    it("quotes the cycle's own offer window", () => {
      const steps = model({ offerHours: 48 }).steps

      expect(steps[3]).toBe(
        "Get an offer on 19 Oct 2026 — pay within 48 hours to keep it"
      )
    })

    it("drops the fourth step when no allocation date is served", () => {
      const steps = model({ allocDate: null }).steps

      expect(steps).toEqual([...INTRO_STEPS])
    })
  })

  describe("the start gate", () => {
    it("is accent on white for an eligible level", () => {
      const built = model()

      expect(built.startOk).toBe(true)
      expect(built.startBg).toBe("var(--accent)")
      expect(built.startColor).toBe("#fff")
    })

    it("is panel on txt4 for an ineligible one", () => {
      const built = model({ levelEligible: false })

      expect(built.startOk).toBe(false)
      expect(built.startBg).toBe("var(--panel)")
      expect(built.startColor).toBe("var(--txt4)")
    })
  })

  describe("the hall catalogue", () => {
    it("takes the name, the room-type label and the served display", () => {
      const halls = model({}, {}, [moremi]).halls

      expect(halls).toEqual([
        {
          id: 1,
          name: "Moremi Hall",
          meta: "Standard · 4 per room",
          fee: "₦120,000",
        },
      ])
    })

    /** Null fee, no figure — and emphatically not the ₦0 it is not. */
    it("carries no figure for a room type the cycle has not priced", () => {
      const halls = model({}, {}, [moremi, unpriced]).halls

      expect(halls[1].fee).toBeNull()
      expect(halls[1].name).toBe("Kofo Ademola Hall")
      expect(JSON.stringify(halls)).not.toContain("₦0")
    })

    /** The server does the gender and closed-to-allocation exclusions. */
    it("draws no rows for an empty catalogue and filters nothing itself", () => {
      expect(model().halls).toEqual([])
      expect(model({}, { gender: "M" }, [moremi]).halls).toHaveLength(1)
    })
  })
})
