import { describe, expect, it } from "vitest"

import {
  incompleteSchools,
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
  status: "ok",
  qverseRevenueMinor: -75_000,
  owedToSchoolMinor: 9_850_000,
  remittedMinor: 4_000_000,
}

const UNREACHABLE: EstateRevenueSchool = {
  slug: "bells",
  name: "Bells University of Technology",
  shortName: "BELLS",
  status: "unreachable",
  qverseRevenueMinor: null,
  owedToSchoolMinor: null,
  remittedMinor: null,
}

const INCOMPLETE: EstateRevenueSchool = {
  slug: "cova",
  name: "Covenant University",
  shortName: "COVA",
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
