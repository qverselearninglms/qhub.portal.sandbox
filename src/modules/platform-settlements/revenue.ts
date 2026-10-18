import type {
  AnsweredRevenueSchool,
  EstateOutstanding,
  EstateRevenue,
  EstateRevenueBySource,
  EstateRevenueSchool,
  IncompleteRevenueSchool,
  UnreachableRevenueSchool,
} from "@/modules/platform-settlements/types"

/**
 * The derivations the estate revenue read needs, kept out of the surfaces so
 * that each of them is stated once and tested once.
 *
 * No copy lives here, and none should: the two missing-school strips, the
 * "showing N of M" line and the reconciliation note are Design's words. These
 * are the numbers and the narrowings those words are about.
 */

/** A school that answered — and so the only kind that HAS figures. */
export function schoolAnswered(
  school: EstateRevenueSchool
): school is AnsweredRevenueSchool {
  return school.status === "ok"
}

/**
 * The schools whose database did not open.
 *
 * This is the retryable kind of missing, and the one list a Retry control may
 * be built from: re-reading these slugs can legitimately produce figures. It
 * is deliberately a separate function from `incompleteSchools()` rather than
 * one that takes a status, so that a caller cannot pass the wrong one into a
 * Retry and offer an operator an act that can only fail.
 */
export function unreachableSchools(
  revenue: EstateRevenue
): UnreachableRevenueSchool[] {
  return revenue.schools.filter(
    (school): school is UnreachableRevenueSchool =>
      school.status === "unreachable"
  )
}

/**
 * The schools that answered and could not be priced.
 *
 * Never retryable: a payment whose gateway-fee payer was never recorded is
 * missing a fact, and asking again produces the same answer for ever. These
 * are reported, not retried.
 */
export function incompleteSchools(
  revenue: EstateRevenue
): IncompleteRevenueSchool[] {
  return revenue.schools.filter(
    (school): school is IncompleteRevenueSchool =>
      school.status === "incomplete"
  )
}

/**
 * The headline, rebuilt from its sources:
 *
 *   Σ fees.minor + commissionMinor − gatewayAbsorbedMinor
 *
 * which equals `totals.qverseRevenueMinor` on a read where both are present.
 *
 * `gatewayOnQverseOwnMinor` is NOT in it. That figure is the fee Qverse pays
 * on its own money — a disclosure, reported beside the breakdown and never
 * deducted from it. Subtracting it here would make this disagree with the
 * headline by exactly that amount.
 */
export function qverseRevenueFromSource(
  bySource: EstateRevenueBySource
): number {
  const fees = bySource.fees.reduce((total, fee) => total + fee.minor, 0)

  return fees + bySource.commissionMinor - bySource.gatewayAbsorbedMinor
}

/** What is owed, under names that cannot be read as each other. */
export type OutstandingTally = {
  /** How many rows this read carries — capped at 100 on the JSON read. */
  rowsShown: number
  /** How many open invoices there are, estate-wide. The `count` field. */
  openInvoices: number
  /** Whether rows were left out, so a caller knows to say so. */
  capped: boolean
}

/**
 * Split `outstanding` into the two numbers a caller actually needs.
 *
 * `count` is every open invoice in the estate; `rows` is capped at 100 unless
 * `everyRow` says this was the CSV's uncapped read. They are different
 * numbers, and a surface that reads `count` as the length of the list it is
 * rendering understates nothing and overstates everything.
 */
export function outstandingTally(
  outstanding: EstateOutstanding
): OutstandingTally {
  return {
    rowsShown: outstanding.rows.length,
    openInvoices: outstanding.count,
    capped:
      !outstanding.everyRow && outstanding.count > outstanding.rows.length,
  }
}
