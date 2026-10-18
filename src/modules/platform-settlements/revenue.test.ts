import { describe, expect, it } from "vitest"

import {
  incompleteSchools,
  mergeRetriedSchools,
  outstandingTally,
  qverseRevenueFromSource,
  schoolAnswered,
  unreachableSchools,
} from "@/modules/platform-settlements/revenue"
import type {
  EstateRevenue,
  EstateRevenueBySource,
  EstateRevenueSchool,
} from "@/modules/platform-settlements/types"

const ANSWERED: EstateRevenueSchool = {
  slug: "unilag",
  name: "University of Lagos",
  shortName: "UNILAG",
  readAt: "2026-10-14T13:22:00Z",
  status: "ok",
  qverseRevenueMinor: -75_000,
  owedToSchoolMinor: 9_850_000,
  remittedMinor: 4_000_000,
}

const UNREACHABLE: EstateRevenueSchool = {
  slug: "bells",
  name: "Bells University of Technology",
  shortName: "BELLS",
  readAt: "2026-10-14T13:05:00Z",
  status: "unreachable",
  qverseRevenueMinor: null,
  owedToSchoolMinor: null,
  remittedMinor: null,
}

const INCOMPLETE: EstateRevenueSchool = {
  slug: "cova",
  name: "Covenant University",
  shortName: "COVA",
  readAt: "2026-10-14T12:40:00Z",
  status: "incomplete",
  qverseRevenueMinor: null,
  owedToSchoolMinor: null,
  remittedMinor: null,
}

/** A read of those schools, with every nullable member answered as null. */
function read(schools: EstateRevenueSchool[]): EstateRevenue {
  return {
    from: "2026-06",
    to: "2026-06",
    complete: schools.every((school) => school.status === "ok"),
    schools,
    totals: null,
    bySource: null,
    months: null,
    outstanding: null,
    unreachable: schools
      .filter((school) => school.status === "unreachable")
      .map((school) => school.slug),
    incomplete: schools
      .filter((school) => school.status === "incomplete")
      .map((school) => school.slug),
  }
}

describe("the two kinds of missing school", () => {
  /**
   * The fixture holds one of each, and they differ in the only dimension the
   * helpers read — a pair of unreachables would pass a merged implementation
   * just as happily.
   */
  const REVENUE = read([ANSWERED, UNREACHABLE, INCOMPLETE])

  it("lists the unreachable ones, which a Retry may be built from", () => {
    expect(unreachableSchools(REVENUE).map((school) => school.slug)).toEqual([
      "bells",
    ])
  })

  it("lists the incomplete ones, which retrying cannot help", () => {
    expect(incompleteSchools(REVENUE).map((school) => school.slug)).toEqual([
      "cova",
    ])
  })

  it("never puts a school in both, nor an answered school in either", () => {
    const retryable = unreachableSchools(REVENUE).map((school) => school.slug)
    const reportOnly = incompleteSchools(REVENUE).map((school) => school.slug)

    expect(retryable).not.toContain("cova")
    expect(reportOnly).not.toContain("bells")
    expect([...retryable, ...reportOnly]).not.toContain("unilag")
  })

  it("is empty for the kind a read does not have", () => {
    expect(unreachableSchools(read([ANSWERED, INCOMPLETE]))).toEqual([])
    expect(incompleteSchools(read([ANSWERED, UNREACHABLE]))).toEqual([])
  })

  it("narrows the figures off a school that did not answer", () => {
    const [school] = read([UNREACHABLE]).schools

    expect(schoolAnswered(school)).toBe(false)
    expect(schoolAnswered(ANSWERED)).toBe(true)
    expect(schoolAnswered(ANSWERED) && ANSWERED.qverseRevenueMinor).toBe(
      -75_000
    )
  })
})

describe("the breakdown reconciles with the headline", () => {
  /**
   * A month that ran BACKWARDS: the gateway absorbed more than the
   * commission brought in, so the headline is negative. The identity holds
   * all the same — it is arithmetic, not an assumption about the sign.
   */
  const BY_SOURCE: EstateRevenueBySource = {
    fees: [
      {
        feeName: "Tuition",
        revenueOwner: "school",
        minor: 2_400_000,
        payments: 120,
      },
      {
        feeName: "Acceptance",
        revenueOwner: "qverse",
        minor: -150_000,
        payments: 3,
      },
    ],
    commissionMinor: 180_000,
    gatewayAbsorbedMinor: 2_505_000,
    gatewayOnQverseOwnMinor: 42_000,
  }

  const HEADLINE_MINOR = -75_000

  it("Σ fees + commission − gatewayAbsorbed === totals.qverseRevenueMinor", () => {
    expect(qverseRevenueFromSource(BY_SOURCE)).toBe(HEADLINE_MINOR)
  })

  /**
   * The disclosure is the fee Qverse pays on its own money. It is reported
   * beside the breakdown and deliberately NOT deducted from it, so a sum
   * that subtracts it disagrees with the headline by exactly its own value —
   * which is why the fixture's is non-zero.
   */
  it("leaves gatewayOnQverseOwn out of the identity", () => {
    expect(BY_SOURCE.gatewayOnQverseOwnMinor).not.toBe(0)
    expect(
      qverseRevenueFromSource(BY_SOURCE) - BY_SOURCE.gatewayOnQverseOwnMinor
    ).not.toBe(HEADLINE_MINOR)
    expect(
      qverseRevenueFromSource({ ...BY_SOURCE, gatewayOnQverseOwnMinor: 0 })
    ).toBe(HEADLINE_MINOR)
  })

  it("is zero-fee safe: a breakdown with no fees is still the identity", () => {
    expect(
      qverseRevenueFromSource({
        fees: [],
        commissionMinor: 180_000,
        gatewayAbsorbedMinor: 2_505_000,
        gatewayOnQverseOwnMinor: 0,
      })
    ).toBe(180_000 - 2_505_000)
  })
})

describe("counting what is outstanding", () => {
  const ROW = {
    invoiceNumber: "INV-2026-0441",
    studentName: "Adaeze Okafor",
    matricNumber: "190403021",
    feeName: "Tuition",
    status: "OVERDUE" as const,
    dueDate: "2026-05-31",
    outstandingMinor: 120_000,
    slug: "unilag",
    schoolName: "University of Lagos",
    schoolShortName: "UNILAG",
  }

  it("keeps the open-invoice count apart from the row count", () => {
    expect(
      outstandingTally({
        totalMinor: 18_400_000,
        count: 412,
        rows: [ROW, { ...ROW, invoiceNumber: "INV-2026-0442" }],
        everyRow: false,
      })
    ).toEqual({ rowsShown: 2, openInvoices: 412, capped: true })
  })

  it("is not capped when the read carried every row", () => {
    expect(
      outstandingTally({
        totalMinor: 120_000,
        count: 1,
        rows: [ROW],
        everyRow: true,
      })
    ).toEqual({ rowsShown: 1, openInvoices: 1, capped: false })
  })

  /**
   * The CSV's read is uncapped, so a big count with a matching row list is
   * complete — `capped` must follow `everyRow` and the two numbers, never
   * the size of the list on its own.
   */
  it("is not capped on the CSV's uncapped read, however many rows", () => {
    const rows = Array.from({ length: 412 }, (_unused, index) => ({
      ...ROW,
      invoiceNumber: `INV-2026-${index}`,
    }))

    expect(
      outstandingTally({
        totalMinor: 18_400_000,
        count: 412,
        rows,
        everyRow: true,
      })
    ).toEqual({ rowsShown: 412, openInvoices: 412, capped: false })
  })

  it("is not capped when nothing is owed", () => {
    expect(
      outstandingTally({ totalMinor: 0, count: 0, rows: [], everyRow: false })
    ).toEqual({ rowsShown: 0, openInvoices: 0, capped: false })
  })
})

describe("B102 §4 · merging a retry into the read already held", () => {
  /**
   * The estate: one school that answered, two that did not. The two silent
   * ones differ in the only dimension the merge reads a row back out on —
   * their slug — and ALL THREE carry a different `readAt`, so a merge that
   * kept the wrong school's read time, or stamped one moment across the
   * row set, cannot pass the assertions below.
   */
  const ABU: EstateRevenueSchool = {
    slug: "abu",
    name: "Ahmadu Bello University",
    shortName: "ABU",
    readAt: "2026-10-14T13:05:00Z",
    status: "unreachable",
    qverseRevenueMinor: null,
    owedToSchoolMinor: null,
    remittedMinor: null,
  }

  const OAU: EstateRevenueSchool = {
    slug: "oau",
    name: "Obafemi Awolowo University",
    shortName: "OAU",
    readAt: "2026-10-14T13:06:00Z",
    status: "unreachable",
    qverseRevenueMinor: null,
    owedToSchoolMinor: null,
    remittedMinor: null,
  }

  /** The aggregates the estate read computed over the school that answered. */
  const TOTALS = {
    qverseRevenueMinor: 4_200_000_00,
    owedToSchoolMinor: 1_150_000_00,
    remittedMinor: 900_000_00,
    discountsGivenMinor: 75_000_00,
  }
  const BY_SOURCE = {
    fees: [
      {
        feeName: "Tuition",
        revenueOwner: "school",
        minor: 2_400_000_00,
        payments: 120,
      },
    ],
    commissionMinor: 300_000_00,
    gatewayAbsorbedMinor: 40_000_00,
    gatewayOnQverseOwnMinor: 61_500_00,
  }
  const MONTHS = [
    { period: "2026-10", collectedMinor: 1_000_000_00 },
    { period: "2026-09", collectedMinor: 900_000_00 },
  ]
  const OUTSTANDING = {
    totalMinor: 185_000_00,
    count: 3,
    rows: [],
    everyRow: false,
  }

  /**
   * The aggregates a NARROWED read answers with — computed over the retried
   * schools alone, and every one of them a different object carrying
   * different figures from the estate's. A fixture that handed both reads
   * the same four objects would pass a merge that took the narrowed ones,
   * which is exactly the failure these assertions exist to catch.
   */
  const SUBTOTALS = {
    qverseRevenueMinor: 310_000_00,
    owedToSchoolMinor: 90_000_00,
    remittedMinor: 25_000_00,
    discountsGivenMinor: 1_000_00,
  }
  const SUB_BY_SOURCE = {
    fees: [
      {
        feeName: "Acceptance",
        revenueOwner: "qverse",
        minor: 110_000_00,
        payments: 7,
      },
    ],
    commissionMinor: 20_000_00,
    gatewayAbsorbedMinor: 3_000_00,
    gatewayOnQverseOwnMinor: 900_00,
  }
  const SUB_MONTHS = [{ period: "2026-10", collectedMinor: 310_000_00 }]
  const SUB_OUTSTANDING = {
    totalMinor: 12_000_00,
    count: 1,
    rows: [],
    everyRow: false,
  }

  /** The estate's own read, or — with `narrowed` — a retry's. */
  function estate(
    schools: EstateRevenueSchool[],
    narrowed = false
  ): EstateRevenue {
    return {
      ...read(schools),
      totals: narrowed ? SUBTOTALS : TOTALS,
      bySource: narrowed ? SUB_BY_SOURCE : BY_SOURCE,
      months: narrowed ? SUB_MONTHS : MONTHS,
      outstanding: narrowed ? SUB_OUTSTANDING : OUTSTANDING,
    }
  }

  const HELD = estate([ANSWERED, ABU, OAU])

  /** ABU comes back; OAU is silent again, with a fresh moment of its own. */
  const RETRIED = estate(
    [
      {
        slug: "abu",
        name: "Ahmadu Bello University",
        shortName: "ABU",
        readAt: "2026-10-14T14:00:00Z",
        status: "ok",
        qverseRevenueMinor: 310_000_00,
        owedToSchoolMinor: 90_000_00,
        remittedMinor: 25_000_00,
      },
      { ...OAU, readAt: "2026-10-14T14:00:30Z" },
    ],
    true
  )

  const merged = mergeRetriedSchools(HELD, RETRIED)

  it("keeps a school that was never re-read, figures and read time alike", () => {
    const unilag = merged.schools.find((school) => school.slug === "unilag")

    // "A school that was fine isn't re-read, so it can't drop out because of
    // a retry" — and its read time is its own, not the retry's.
    expect(unilag).toBe(ANSWERED)
    expect(unilag?.readAt).toBe("2026-10-14T13:22:00Z")
    expect(unilag?.status === "ok" && unilag.qverseRevenueMinor).toBe(-75_000)
  })

  it("takes the retried school's new row, and its new read time with it", () => {
    const abu = merged.schools.find((school) => school.slug === "abu")

    expect(abu?.status).toBe("ok")
    expect(abu?.status === "ok" && abu.qverseRevenueMinor).toBe(310_000_00)
    expect(abu?.readAt).toBe("2026-10-14T14:00:00Z")
  })

  it("leaves a school that failed again listed, with the moment it was tried", () => {
    const oau = merged.schools.find((school) => school.slug === "oau")

    expect(oau?.status).toBe("unreachable")
    expect(oau?.readAt).toBe("2026-10-14T14:00:30Z")
    expect(merged.unreachable).toContain("oau")
  })

  it("re-counts the two missing lists, and `complete` with them", () => {
    expect(merged.unreachable).toEqual(["oau"])
    expect(merged.incomplete).toEqual([])
    expect(merged.complete).toBe(false)
    expect(HELD.unreachable, "the held read is not mutated").toEqual([
      "abu",
      "oau",
    ])
  })

  it("says complete once every school has come back", () => {
    const all = mergeRetriedSchools(
      HELD,
      estate(
        [
          {
            ...ABU,
            status: "ok",
            qverseRevenueMinor: 1,
            owedToSchoolMinor: 1,
            remittedMinor: 1,
          } as EstateRevenueSchool,
          {
            ...OAU,
            status: "ok",
            qverseRevenueMinor: 2,
            owedToSchoolMinor: 2,
            remittedMinor: 2,
          } as EstateRevenueSchool,
        ],
        true
      )
    )

    expect(all.unreachable).toEqual([])
    expect(all.complete).toBe(true)
  })

  it("keeps the estate's own order, with no row added or dropped", () => {
    expect(merged.schools.map((school) => school.slug)).toEqual([
      "unilag",
      "abu",
      "oau",
    ])
  })

  /**
   * The four aggregates in the narrowed answer were computed over the
   * RETRIED schools alone. Taking any of them would put a two-school
   * subtotal under a label that says "All schools".
   */
  it("never takes the narrowed read's estate-wide aggregates", () => {
    // By identity AND by figure. The narrowed read carries a different
    // object with different numbers in each of the four slots, so neither
    // check can pass on the other read's answer.
    expect(merged.totals).toBe(TOTALS)
    expect(merged.bySource).toBe(BY_SOURCE)
    expect(merged.months).toBe(MONTHS)
    expect(merged.outstanding).toBe(OUTSTANDING)

    expect(merged.totals?.qverseRevenueMinor).toBe(4_200_000_00)
    expect(merged.totals?.discountsGivenMinor).toBe(75_000_00)
    expect(merged.bySource?.commissionMinor).toBe(300_000_00)
    expect(merged.bySource?.fees.map((fee) => fee.feeName)).toEqual(["Tuition"])
    expect(merged.months?.map((month) => month.period)).toEqual([
      "2026-10",
      "2026-09",
    ])
    expect(merged.outstanding?.count).toBe(3)

    // And not one of the narrowed read's own figures reached the merge.
    expect(merged.totals?.qverseRevenueMinor).not.toBe(310_000_00)
    expect(merged.bySource?.commissionMinor).not.toBe(20_000_00)
    expect(merged.months).toHaveLength(2)
    expect(merged.outstanding?.totalMinor).not.toBe(12_000_00)
  })

  it("ignores a slug the held read does not have, rather than appending it", () => {
    const stranger = mergeRetriedSchools(
      HELD,
      estate(
        [
          {
            ...ABU,
            slug: "nobody",
            status: "ok",
            qverseRevenueMinor: 5,
            owedToSchoolMinor: 5,
            remittedMinor: 5,
          } as EstateRevenueSchool,
        ],
        true
      )
    )

    expect(stranger.schools.map((school) => school.slug)).toEqual([
      "unilag",
      "abu",
      "oau",
    ])
  })
})
