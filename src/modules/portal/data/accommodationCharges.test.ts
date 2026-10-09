import { describe, expect, it } from "vitest"

import { DASH } from "@/modules/portal/data/accommodation"
import {
  CHARGES_COLUMNS,
  CHARGES_EMPTY,
  CHARGES_HEADERS,
  CHARGES_SUB,
  chargeKpis,
  chargeRows,
  refundConfirm,
  refundedNotice,
} from "@/modules/portal/data/accommodationCharges"

import type { ChargeMeta, ChargeRow } from "@/services/accommodationApi"

/** Accommodation → Payments. */

const localIso = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m, d, h, min).toISOString()

const meta: ChargeMeta = {
  total: 12,
  currentPage: 1,
  lastPage: 2,
  perPage: 8,
  collected: { minor: 180000000, display: "₦1,800,000" },
  refundsDue: { minor: 9000000, display: "₦90,000" },
  refundsDueCount: 2,
  damagesUnpaid: { minor: 3300000, display: "₦33,000" },
}

const charge: ChargeRow = {
  id: 91,
  reference: "HST-1041",
  kind: "HOSTEL_FEE",
  status: "PAID",
  applicationId: 41,
  studentId: 9,
  userId: 9,
  amount: { minor: 18000000, display: "₦180,000" },
  refundAmount: { minor: 0, display: "₦0" },
  place: "Moremi Hall A104",
  items: [],
  chargedAt: localIso(2026, 9, 12, 9, 14),
  refundedAt: null,
  invoiceId: 5,
  paymentId: 6,
  refundPayable: false,
  name: "Adaeze Okafor",
  matric: "UNILAG/2023/41207",
}

describe("the table's shape", () => {
  it("names the seven drawn columns in the drawn order", () => {
    expect(CHARGES_HEADERS).toEqual([
      "REF",
      "PAYER",
      "FOR",
      "AMOUNT",
      "WHEN",
      "STATUS",
      "",
    ])
    expect(CHARGES_COLUMNS).toBe(
      "110px minmax(0,1.3fr) minmax(0,1.3fr) 150px 110px 110px auto"
    )
  })

  it("carries the drawn sub and empty line", () => {
    expect(CHARGES_SUB).toBe(
      "Paid by students in the app through the school's gateway · hostel fees are set per room type in Cycle & settings · the hall register's existing residents paid outside Qverse"
    )
    expect(CHARGES_EMPTY).toBe(
      "No payments yet — they arrive once offers go out."
    )
  })

  /*
   * The view model builds a `method` field and the drawn table has no method
   * column. Nothing in the row shape carries one.
   */
  it("builds no method cell, because none is drawn", () => {
    expect(Object.keys(chargeRows([charge])[0])).not.toContain("method")
    expect(CHARGES_HEADERS).not.toContain("METHOD")
  })
})

describe("the four KPI tiles (acPyKpis, js:445)", () => {
  it("is the drawn labels in the drawn order", () => {
    expect(
      chargeKpis(meta, { hostelPayments: 10, offersOut: 6 }).map((k) => k.label)
    ).toEqual([
      "Collected",
      "Awaiting payment",
      "Refunds due",
      "Damages unpaid",
    ])
  })

  it("takes three figures off the meta the list computes over the cycle", () => {
    const tiles = chargeKpis(meta, { hostelPayments: 10, offersOut: 6 })

    expect(tiles[0]).toEqual({
      label: "Collected",
      value: "₦1,800,000",
      sub: "10 payments",
    })
    expect(tiles[2]).toEqual({
      label: "Refunds due",
      value: "₦90,000",
      sub: "2 to pay at the bursary",
    })
    expect(tiles[3]).toEqual({
      label: "Damages unpaid",
      value: "₦33,000",
      sub: "billed at check-out",
    })
  })

  /*
   * "Awaiting payment" is the naira value of every OFFERED bed, which needs
   * each offer's room-type fee — and no read on the module serves the cycle's
   * fees. The drawn label and the served sub stand; the figure is the dash,
   * because ₦0 would be a measurement.
   */
  it("draws the dash for the one figure the API serves no read for", () => {
    expect(chargeKpis(meta, { hostelPayments: 10, offersOut: 6 })[1]).toEqual({
      label: "Awaiting payment",
      value: DASH,
      sub: "6 offers out",
    })
  })
})

describe("the row's seven cells (acPyRows, js:451)", () => {
  it("composes the payer, the purpose and the timestamp as drawn", () => {
    const row = chargeRows([charge])[0]

    expect(row.ref).toBe("HST-1041")
    expect(row.who).toBe("Adaeze Okafor · UNILAG/2023/41207")
    expect(row.kind).toBe("Hostel fee · Moremi Hall A104")
    expect(row.amount).toBe("₦180,000")
    expect(row.when).toBe("12 Oct · 09:14")
  })

  it("names a damages charge as drawn", () => {
    expect(
      chargeRows([
        {
          ...charge,
          kind: "DAMAGES",
          place: "Moremi Hall · Room A104 · Bed B",
        },
      ])[0].kind
    ).toBe("Damages · Moremi Hall · Room A104 · Bed B")
  })

  it("adds the refund clause to the amount once there is one", () => {
    expect(
      chargeRows([
        {
          ...charge,
          status: "REFUND_DUE",
          refundAmount: { minor: 9000000, display: "₦90,000" },
          refundPayable: true,
        },
      ])[0].amount
    ).toBe("₦180,000 · refund ₦90,000")
  })

  it("opens the status's underscore up, as drawn", () => {
    expect(
      chargeRows([{ ...charge, status: "REFUND_DUE" }])[0].status.text
    ).toBe("REFUND DUE")
    expect(chargeRows([charge])[0].status.text).toBe("PAID")
  })

  it("tones the status as drawn", () => {
    expect(chargeRows([charge])[0].status.tone).toBe("var(--accent)")
    expect(
      chargeRows([{ ...charge, status: "REFUND_DUE" }])[0].status.tone
    ).toBe("var(--warn)")
    expect(chargeRows([{ ...charge, status: "UNPAID" }])[0].status.tone).toBe(
      "var(--neg)"
    )
    expect(chargeRows([{ ...charge, status: "REFUNDED" }])[0].status.tone).toBe(
      "var(--txt3)"
    )
  })

  /*
   * The action is gated on the server's own `refundPayable`, not on a client
   * reading of the status string.
   */
  it("offers 'Mark refunded' on the server's own refundPayable alone", () => {
    expect(chargeRows([charge])[0].actOn).toBe(false)
    expect(
      chargeRows([{ ...charge, status: "REFUND_DUE", refundPayable: true }])[0]
        .actOn
    ).toBe(true)
    // A status that says REFUND_DUE with the flag down is still not offered.
    expect(
      chargeRows([{ ...charge, status: "REFUND_DUE", refundPayable: false }])[0]
        .actOn
    ).toBe(false)
  })

  it("draws dashes for a charge with no application behind it", () => {
    expect(
      chargeRows([{ ...charge, name: null, matric: null, place: null }])[0].who
    ).toBe(`${DASH} · ${DASH}`)
  })
})

describe("the refund confirm (js:455)", () => {
  it("is the drawn confirm, quoting the figure that moved and who it went to", () => {
    const row = chargeRows([
      {
        ...charge,
        status: "REFUND_DUE",
        refundAmount: { minor: 9000000, display: "₦90,000" },
        refundPayable: true,
      },
    ])[0]

    expect(refundConfirm(row)).toEqual({
      title: "Mark HST-1041 refunded?",
      body: "Refunds are paid at the bursary or through the gateway — this records that ₦90,000 went back to Adaeze Okafor and tells them. Only mark it after the money has moved.",
      label: "Mark refunded",
    })
    expect(refundedNotice(row)).toBe(
      "HST-1041 marked refunded — Adaeze Okafor notified"
    )
  })
})
