import {
  DASH,
  TONE,
  accDateTime,
  type Badge,
} from "@/modules/portal/data/accommodation"

import type { ChargeMeta, ChargeRow } from "@/services/accommodationApi"

/**
 * Accommodation → Payments (`acTPy`).
 *
 * Canvas authority: the `<!-- payments -->` block and js:443-460.
 */

export const CHARGES_SUB =
  "Paid by students in the app through the school's gateway · hostel fees are set per room type in Cycle & settings · the hall register's existing residents paid outside Qverse"

export const CHARGES_EMPTY = "No payments yet — they arrive once offers go out."

export const CHARGES_COLUMNS =
  "110px minmax(0,1.3fr) minmax(0,1.3fr) 150px 110px 110px auto"

export const CHARGES_HEADERS = [
  "REF",
  "PAYER",
  "FOR",
  "AMOUNT",
  "WHEN",
  "STATUS",
  "",
] as const

export type Kpi = { label: string; value: string; sub: string }

/**
 * The four tiles (acPyKpis, js:445-450).
 *
 * THREE COME OFF `meta`, computed over the WHOLE cycle rather than the page,
 * which is why the list serves them at all.
 *
 * "AWAITING PAYMENT" HAS NO READ. Its figure is the naira value of every
 * OFFERED bed, which needs each offer's room-type fee — and no endpoint on
 * this module serves the cycle's room-type fees (see
 * `accommodationHalls`). The drawn tile keeps its label and its sub, which IS
 * served (`{n} offers out`), and its value is the canvas's own absent-value
 * dash. Reported as a design gap: `₦0` would be a measurement and this is the
 * absence of one.
 */
export function chargeKpis(
  meta: ChargeMeta,
  counts: { hostelPayments: number; offersOut: number }
): Kpi[] {
  return [
    {
      label: "Collected",
      value: meta.collected.display,
      // The canvas counts HOSTEL payments, not every charge — a damages row is
      // money owed, not money taken, which the fourth tile counts separately.
      // So this is the hostel-fee list's own total, not the page's.
      sub: `${counts.hostelPayments} payments`,
    },
    {
      label: "Awaiting payment",
      value: DASH,
      sub: `${counts.offersOut} offers out`,
    },
    {
      label: "Refunds due",
      value: meta.refundsDue.display,
      sub: `${meta.refundsDueCount} to pay at the bursary`,
    },
    {
      label: "Damages unpaid",
      value: meta.damagesUnpaid.display,
      sub: "billed at check-out",
    },
  ]
}

function chargeTone(status: string): Badge {
  const tone =
    status === "PAID"
      ? TONE.good
      : status === "REFUND_DUE"
        ? TONE.warn
        : status === "UNPAID"
          ? TONE.neg
          : TONE.mute

  // The drawn label is the wire word with its underscore opened up, so
  // REFUND_DUE reads "REFUND DUE" (js:452).
  return { text: status.replace("_", " "), tone: tone[0], bg: tone[1] }
}

export type ChargeTableRow = {
  id: number
  ref: string
  who: string
  kind: string
  amount: string
  when: string
  status: Badge
  /** "Mark refunded" is offered on REFUND_DUE only — the server's own flag. */
  actOn: boolean
  payerName: string
  refundDisplay: string
}

/**
 * The seven drawn cells (acPyRows, js:451-456).
 *
 * The view model also builds a `method` field and THE DRAWN TABLE HAS NO
 * METHOD COLUMN. It is not built here; adding a column Design did not draw
 * would be the improvisation this slice forbids.
 *
 * `refundPayable` is the server's own REFUND_DUE flag and is what the action
 * is gated on, rather than a client comparison of the status string.
 */
export function chargeRows(rows: readonly ChargeRow[]): ChargeTableRow[] {
  return rows.map((row) => ({
    id: row.id,
    ref: row.reference,
    who: `${row.name ?? DASH} · ${row.matric ?? DASH}`,
    kind:
      (row.kind === "DAMAGES" ? "Damages · " : "Hostel fee · ") +
      (row.place ?? ""),
    amount:
      row.amount.display +
      (row.refundAmount.minor > 0
        ? ` · refund ${row.refundAmount.display}`
        : ""),
    when: accDateTime(row.chargedAt),
    status: chargeTone(row.status),
    actOn: row.refundPayable,
    payerName: row.name ?? DASH,
    refundDisplay: row.refundAmount.display,
  }))
}

/** The drawn refund confirm (js:455). */
export function refundConfirm(row: ChargeTableRow): {
  title: string
  body: string
  label: string
} {
  return {
    title: `Mark ${row.ref} refunded?`,
    body:
      "Refunds are paid at the bursary or through the gateway — this records " +
      `that ${row.refundDisplay} went back to ${row.payerName} and tells them. ` +
      "Only mark it after the money has moved.",
    label: "Mark refunded",
  }
}

export function refundedNotice(row: ChargeTableRow): string {
  return `${row.ref} marked refunded — ${row.payerName} notified`
}
