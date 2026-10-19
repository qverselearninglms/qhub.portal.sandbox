import { describe, expect, it } from "vitest"

import {
  estateRevenueCsvQuerySchema,
  estateRevenueQuerySchema,
  estateRevenueSchema,
  estateRevenueSchoolSchema,
  recordRemittanceSchema,
  settlementLineSchema,
  settlementStatementSchema,
  settlementStatementSummarySchema,
} from "@/modules/platform-settlements/schemas"
import { isSettlementRefusalCode } from "@/modules/platform-settlements/refusal"

/** A draft that nets backwards: no reference yet, and a negative month. */
const DRAFT = {
  period: "2026-06",
  status: "DRAFT",
  statusLabel: "Draft · June 2026",
  reference: null,
  carriedForward: true,
  closedWithNothingToRemit: false,
  closedNettingToZero: false,
  pinned: false,
  auditSentence: null,
  gatewayFeeBearer: "school",
  remitTo: null,
  payableTo: null,
  shortName: null,
  figures: {
    grossMinor: 150_000,
    gatewayFeeMinor: -2_250,
    commissionMinor: -7_500,
    netMinor: -1_250_00,
    carriedMinor: -1_400_00,
  },
  lines: [
    {
      paymentId: 9_912,
      paymentReference: "PAY-9912",
      invoiceNumber: "INV-2026-0441",
      payerName: null,
      matricNumber: null,
      feeName: "Tuition",
      settlementCategory: "TUITION",
      eventAt: "2026-06-14T09:12:03+01:00",
      late: null,
      refund: true,
      invoiceAmountMinor: -150_000,
      paidMinor: -150_000,
      schoolShareMinor: -142_500,
      gatewayFeeMinor: -2_250,
      revenueOwner: "SCHOOL",
      qverseSplitPct: null,
      commissionBps: 500,
      commissionMinor: -7_500,
      netMinor: -140_250,
    },
  ],
  directPaid: [],
  issuedAt: null,
  issuedByName: null,
  remittedAt: null,
  remittedReference: null,
  withdrawn: [],
}

describe("parsing a month", () => {
  it("accepts a null reference and a negative net", () => {
    const parsed = settlementStatementSchema.parse(DRAFT)

    expect(parsed.reference).toBe(null)
    expect(parsed.figures.netMinor).toBe(-125_000)
    expect(parsed.figures.carriedMinor).toBeLessThan(0)
  })

  it("refuses a net that is not a whole number of kobo", () => {
    const float = {
      ...DRAFT,
      figures: { ...DRAFT.figures, netMinor: -1_250.5 },
    }

    expect(() => settlementStatementSchema.parse(float)).toThrow()
  })

  it("keeps a figure the server added that the schema does not name", () => {
    const extra = {
      ...DRAFT,
      figures: { ...DRAFT.figures, withheldMinor: -500 },
    }

    expect(settlementStatementSchema.parse(extra).figures.withheldMinor).toBe(
      -500
    )
  })

  it("keeps an unnamed field on a line rather than dropping it", () => {
    const line = settlementLineSchema.parse({
      ...DRAFT.lines[0],
      disputeRef: "D-77",
    })

    expect(line.disputeRef).toBe("D-77")
  })
})

/** A DRAFT row of the index: no reference, not issued, netting backwards. */
const SUMMARY_ROW = {
  period: "2026-06",
  status: "DRAFT",
  statusLabel: "Draft · 41 payments",
  carriedForward: true,
  netMinor: -125_000,
  reference: null,
  issuedAt: null,
}

describe("parsing a row of the index", () => {
  it("accepts a null reference, a null issuedAt and a negative net", () => {
    const row = settlementStatementSummarySchema.parse(SUMMARY_ROW)

    expect(row.reference).toBe(null)
    expect(row.issuedAt).toBe(null)
    expect(row.netMinor).toBe(-125_000)
  })

  it("is seven keys — a summary, never the whole month", () => {
    const row = settlementStatementSummarySchema.parse(SUMMARY_ROW)

    expect(Object.keys(row).sort()).toEqual([
      "carriedForward",
      "issuedAt",
      "netMinor",
      "period",
      "reference",
      "status",
      "statusLabel",
    ])
  })

  /**
   * The two shapes are disjoint, and this is where: the row carries its net
   * at the top level, the month keeps its net inside `figures` and has no
   * top-level `netMinor` at all. So a month cannot pass for a row — which is
   * the guard that matters, because nothing parses these responses at
   * runtime and a list mistyped as `SettlementStatement[]` would otherwise go
   * unnoticed at every call site.
   */
  it("will not accept a whole month, which keeps its net in `figures`", () => {
    expect(DRAFT).not.toHaveProperty("netMinor")
    expect(settlementStatementSummarySchema.safeParse(DRAFT).success).toBe(
      false
    )
  })

  it("and the month will not accept a row", () => {
    expect(settlementStatementSchema.safeParse(SUMMARY_ROW).success).toBe(false)
  })

  it("refuses a net that is not a whole number of kobo", () => {
    expect(() =>
      settlementStatementSummarySchema.parse({
        ...SUMMARY_ROW,
        netMinor: -1_250.5,
      })
    ).toThrow()
  })
})

describe("the remittance reference", () => {
  const sixty = "R".repeat(60)

  it("measures its 60 after trimming, not before", () => {
    expect(
      recordRemittanceSchema.safeParse({ reference: `  ${sixty}  ` }).success
    ).toBe(true)
    expect(recordRemittanceSchema.safeParse({ reference: sixty }).success).toBe(
      true
    )
  })

  it("refuses a sixty-first character", () => {
    expect(
      recordRemittanceSchema.safeParse({ reference: "R".repeat(61) }).success
    ).toBe(false)
  })

  it("sends the trimmed string, which is what the server measures", () => {
    expect(recordRemittanceSchema.parse({ reference: "  RS-01  " })).toEqual({
      reference: "RS-01",
    })
  })

  it("refuses a whitespace-only reference, as the server does", () => {
    expect(recordRemittanceSchema.safeParse({ reference: "   " }).success).toBe(
      false
    )
  })
})

/**
 * One estate read. June 2026, two schools missing out of three, and a
 * headline that went NEGATIVE: the gateway absorbed more than the commission
 * brought in. Nothing in this module may assume a figure is positive.
 */
const REVENUE = {
  from: "2026-06",
  to: "2026-06",
  complete: false,
  schools: [
    {
      slug: "unilag",
      name: "University of Lagos",
      shortName: "UNILAG",
      readAt: "2026-10-14T13:22:00Z",
      status: "ok",
      qverseRevenueMinor: -75_000,
      owedToSchoolMinor: 9_850_000,
      remittedMinor: 4_000_000,
    },
    {
      slug: "bells",
      name: "Bells University of Technology",
      shortName: "BELLS",
      readAt: "2026-10-14T13:05:00Z",
      status: "unreachable",
      qverseRevenueMinor: null,
      owedToSchoolMinor: null,
      remittedMinor: null,
    },
    {
      slug: "cova",
      name: "Covenant University",
      shortName: "COVA",
      readAt: "2026-10-14T12:40:00Z",
      status: "incomplete",
      qverseRevenueMinor: null,
      owedToSchoolMinor: null,
      remittedMinor: null,
    },
  ],
  totals: {
    qverseRevenueMinor: -75_000,
    owedToSchoolMinor: 9_850_000,
    remittedMinor: 4_000_000,
    discountsGivenMinor: 320_000,
  },
  bySource: {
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
    /** Non-zero on purpose: a disclosure of zero would prove nothing. */
    gatewayOnQverseOwnMinor: 42_000,
  },
  months: [
    { period: "2026-06", collectedMinor: 5_600_000 },
    { period: "2026-05", collectedMinor: 4_100_000 },
  ],
  outstanding: {
    totalMinor: 18_400_000,
    count: 412,
    rows: [
      {
        invoiceNumber: "INV-2026-0441",
        studentName: "Adaeze Okafor",
        matricNumber: "190403021",
        feeName: "Tuition",
        status: "PARTIALLY_PAID",
        dueDate: "2026-05-31",
        outstandingMinor: 120_000,
        slug: "unilag",
        schoolName: "University of Lagos",
        schoolShortName: "UNILAG",
      },
      {
        invoiceNumber: "INV-2026-0442",
        studentName: null,
        matricNumber: null,
        feeName: "Acceptance",
        status: "OVERDUE",
        dueDate: null,
        outstandingMinor: 50_000,
        slug: "unilag",
        schoolName: "University of Lagos",
        schoolShortName: "UNILAG",
      },
    ],
    everyRow: false,
  },
  unreachable: ["bells"],
  incomplete: ["cova"],
}

describe("parsing the estate revenue read", () => {
  it("accepts a negative headline, on the school and on the totals", () => {
    const parsed = estateRevenueSchema.parse(REVENUE)
    const [first] = parsed.schools

    expect(parsed.totals?.qverseRevenueMinor).toBe(-75_000)
    expect(first.status).toBe("ok")
    expect(first.status === "ok" && first.qverseRevenueMinor).toBe(-75_000)
  })

  it("refuses a headline that is not a whole number of kobo", () => {
    expect(() =>
      estateRevenueSchema.parse({
        ...REVENUE,
        totals: { ...REVENUE.totals, qverseRevenueMinor: -75_000.5 },
      })
    ).toThrow()
  })

  it("keeps the months in the order the server sent, newest first", () => {
    const parsed = estateRevenueSchema.parse(REVENUE)

    expect(parsed.months?.map((month) => month.period)).toEqual([
      "2026-06",
      "2026-05",
    ])
  })
})

describe("the two kinds of missing school", () => {
  it("stay distinct, and are not merged into one list", () => {
    const parsed = estateRevenueSchema.parse(REVENUE)

    expect(parsed.unreachable).toEqual(["bells"])
    expect(parsed.incomplete).toEqual(["cova"])
    expect(parsed.unreachable).not.toContain("cova")
    expect(parsed.incomplete).not.toContain("bells")
    expect(parsed.schools.map((school) => school.status)).toEqual([
      "ok",
      "unreachable",
      "incomplete",
    ])
  })

  it("narrows the figures: only an answered school has any", () => {
    const parsed = estateRevenueSchema.parse(REVENUE)
    const missing = parsed.schools.filter((school) => school.status !== "ok")

    expect(missing).toHaveLength(2)
    missing.forEach((school) => {
      expect(school.qverseRevenueMinor).toBe(null)
      expect(school.owedToSchoolMinor).toBe(null)
      expect(school.remittedMinor).toBe(null)
    })
  })

  it("refuses an unreachable school that carries figures", () => {
    expect(
      estateRevenueSchoolSchema.safeParse({
        ...REVENUE.schools[1],
        qverseRevenueMinor: 0,
      }).success
    ).toBe(false)
  })

  it("refuses an answered school whose figures are null", () => {
    expect(
      estateRevenueSchoolSchema.safeParse({
        ...REVENUE.schools[0],
        qverseRevenueMinor: null,
      }).success
    ).toBe(false)
  })

  it("refuses a fourth kind of status rather than reading it as answered", () => {
    expect(
      estateRevenueSchoolSchema.safeParse({
        ...REVENUE.schools[1],
        status: "pending",
      }).success
    ).toBe(false)
  })

  /**
   * B102 §4's merge keeps "each school's own read time", and §C4 draws it
   * ("Read 14 Oct, 14:22", "last tried {HH:mm}"). Both need the moment on
   * the SCHOOL and not on the response, including on the two kinds that
   * carry no figures: a school that did not respond was still tried.
   */
  it("carries a read time on every kind of row, each its own", () => {
    const parsed = estateRevenueSchema.parse(REVENUE)

    expect(parsed.schools.map((school) => school.readAt)).toEqual([
      "2026-10-14T13:22:00Z",
      "2026-10-14T13:05:00Z",
      "2026-10-14T12:40:00Z",
    ])
    expect(new Set(parsed.schools.map((s) => s.readAt)).size).toBe(3)
  })

  it("refuses a school with no read time at all", () => {
    for (const school of REVENUE.schools) {
      const { readAt: _dropped, ...without } = school

      expect(estateRevenueSchoolSchema.safeParse(without).success).toBe(false)
    }
  })
})

describe("a read nobody answered", () => {
  const SILENT = {
    ...REVENUE,
    schools: [REVENUE.schools[1], REVENUE.schools[2]],
    totals: null,
    bySource: null,
    months: null,
    outstanding: null,
  }

  it("keeps its nulls as nulls, and never as zeros", () => {
    const parsed = estateRevenueSchema.parse(SILENT)

    expect(parsed.totals).toBe(null)
    expect(parsed.bySource).toBe(null)
    expect(parsed.months).toBe(null)
    expect(parsed.outstanding).toBe(null)
    expect(parsed.totals?.qverseRevenueMinor).toBeUndefined()
  })

  /**
   * The guard that makes the null meaningful: an all-zero totals object is a
   * DIFFERENT answer — "they answered, and it came to nothing" — so the two
   * must not be interchangeable at the schema.
   */
  it("is not the same read as one whose totals came to zero", () => {
    const zeroed = estateRevenueSchema.parse({
      ...SILENT,
      totals: {
        qverseRevenueMinor: 0,
        owedToSchoolMinor: 0,
        remittedMinor: 0,
        discountsGivenMinor: 0,
      },
    })

    expect(zeroed.totals).not.toBe(null)
    expect(zeroed.totals?.qverseRevenueMinor).toBe(0)
  })

  it("refuses an empty object standing in for the totals", () => {
    expect(
      estateRevenueSchema.safeParse({ ...SILENT, totals: {} }).success
    ).toBe(false)
  })
})

describe("outstanding", () => {
  it("counts every open invoice, not the rows it carries", () => {
    const parsed = estateRevenueSchema.parse(REVENUE)

    expect(parsed.outstanding?.count).toBe(412)
    expect(parsed.outstanding?.rows).toHaveLength(2)
    expect(parsed.outstanding?.count).not.toBe(parsed.outstanding?.rows.length)
    expect(parsed.outstanding?.everyRow).toBe(false)
  })

  it("refuses an invoice status outside the three open ones", () => {
    expect(
      estateRevenueSchema.safeParse({
        ...REVENUE,
        outstanding: {
          ...REVENUE.outstanding,
          rows: [{ ...REVENUE.outstanding.rows[0], status: "PAID" }],
        },
      }).success
    ).toBe(false)
  })
})

describe("the revenue query", () => {
  it("sends `from` alone and lets the server default `to`", () => {
    expect(estateRevenueQuerySchema.parse({ from: "2026-06" })).toEqual({
      from: "2026-06",
    })
  })

  it("refuses a month that is not YYYY-MM", () => {
    expect(estateRevenueQuerySchema.safeParse({ from: "2026-6" }).success).toBe(
      false
    )
    expect(
      estateRevenueQuerySchema.safeParse({ from: "2026-13" }).success
    ).toBe(false)
    expect(
      estateRevenueQuerySchema.safeParse({ from: "2026-06-01" }).success
    ).toBe(false)
  })

  it("carries the retry slugs through untouched", () => {
    expect(
      estateRevenueQuerySchema.parse({
        from: "2026-06",
        to: "2026-07",
        schools: ["bells", "cova"],
      })
    ).toEqual({ from: "2026-06", to: "2026-07", schools: ["bells", "cova"] })
  })

  /**
   * Axios drops an empty array from the query string, so the request that
   * would leave the client has no `schools[]` at all — which the API reads
   * as EVERY school. Refusing it here is the only thing standing between a
   * retry of nothing and an estate-wide read.
   */
  it("refuses an empty retry, which the wire cannot express", () => {
    expect(
      estateRevenueQuerySchema.safeParse({ from: "2026-06", schools: [] })
        .success
    ).toBe(false)
  })

  it("strips `schools` from the CSV's query rather than sending it", () => {
    const csv = estateRevenueCsvQuerySchema.parse({
      from: "2026-06",
      to: "2026-07",
      schools: ["bells"],
    })

    expect(csv).toEqual({ from: "2026-06", to: "2026-07" })
    expect(csv).not.toHaveProperty("schools")
  })
})

/**
 * The three bursary codes, against the strings the server actually emits.
 *
 * All three shipped WRONG and nothing failed: `settlementRefusal()` narrows
 * to KNOWN and answers null for anything else, so a real refusal fell
 * through to the generic line and the operator never saw the sentence the
 * server wrote for them. A code the client misspells is a no-op, not an
 * error — which is why this is asserted against the server's own constants
 * rather than against the canvas's or the ruling's wording.
 *
 * Server side, `rg -o 'BURSARY_[A-Z_]*' app/`:
 *   BURSARY_CONTACT_REQUIRED · BURSARY_CONTACT_NAME_REQUIRED ·
 *   BURSARY_CONTACT_EMAIL_INVALID
 */
describe("the bursary refusal codes", () => {
  const SERVER_CODES = [
    "BURSARY_CONTACT_REQUIRED",
    "BURSARY_CONTACT_NAME_REQUIRED",
    "BURSARY_CONTACT_EMAIL_INVALID",
  ] as const

  it("knows every bursary code the server can send", () => {
    for (const code of SERVER_CODES) {
      expect(isSettlementRefusalCode(code)).toBe(true)
    }
  })

  it("no longer carries the three spellings that matched nothing", () => {
    // The discriminating half: "knows the right ones" would also pass for a
    // set that kept the wrong ones alongside them, and a dead code in the
    // union is a branch a later surface writes and never reaches.
    for (const stale of [
      "BURSARY_NO_CONTACT",
      "BURSARY_NAME_REQUIRED",
      "BURSARY_EMAIL_INVALID",
    ]) {
      expect(isSettlementRefusalCode(stale)).toBe(false)
    }
  })
})

/**
 * The two line fields the server can answer null for.
 *
 * A fee deleted after its payment was taken leaves the join with nothing to
 * say, and the statement still renders the line.
 */
describe("a statement line whose fee has gone", () => {
  it("parses with no fee name and no category", () => {
    const line = {
      paymentId: 11,
      paymentReference: "PAY-9001",
      invoiceNumber: "INV-2201",
      payerName: "A. Bello",
      matricNumber: "U/2026/001",
      feeName: null,
      settlementCategory: null,
      eventAt: "2026-10-04 09:12:00",
      late: null,
      invoiceAmountMinor: 120_000_00,
      paidMinor: 120_000_00,
      schoolShareMinor: 120_000_00,
      gatewayFeeMinor: 1_800_00,
      revenueOwner: "SCHOOL",
      qverseSplitPct: null,
      commissionBps: 250,
      commissionMinor: 3_000_00,
      netMinor: 115_200_00,
    }

    const parsed = settlementLineSchema.parse(line)

    expect(parsed.feeName).toBeNull()
    expect(parsed.settlementCategory).toBeNull()
  })

  it("still refuses a line whose figures are missing", () => {
    // The nullability is two named fields, not a loosening of the shape.
    expect(() =>
      settlementLineSchema.parse({
        paymentId: 11,
        paymentReference: "PAY-9001",
        invoiceNumber: "INV-2201",
        payerName: null,
        matricNumber: null,
        feeName: null,
        settlementCategory: null,
        eventAt: "2026-10-04 09:12:00",
        late: null,
      })
    ).toThrow()
  })
})
