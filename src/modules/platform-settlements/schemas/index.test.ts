import { describe, expect, it } from "vitest"

import {
  recordRemittanceSchema,
  settlementLineSchema,
  settlementStatementSchema,
  settlementStatementSummarySchema,
} from "@/modules/platform-settlements/schemas"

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
