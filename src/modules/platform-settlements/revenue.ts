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
 * B102 §4's retry, as a merge: "Results merge into the current read, keeping
 * each school's own read time. The strip re-counts from the merged state. If
 * a retried school fails again, it stays listed. A school that was fine
 * isn't re-read, so it can't drop out because of a retry."
 *
 * `retried` is the answer to a NARROWED read — `schools[]` carrying only the
 * slugs that did not respond. Every one of its estate-wide members was
 * therefore computed over those schools ALONE, and taking any of them would
 * silently replace the estate's figures with a two-school subtotal. So:
 *
 * - `schools` — merged BY SLUG, the retried row over the held one. A held
 *   school the retry did not ask about keeps its row and its own `readAt`
 *   untouched, which is the ruling's last two clauses. A slug in `retried`
 *   that the held read does not have is IGNORED rather than appended: the
 *   caller only ever asks for slugs it holds, and a narrowed read is not
 *   evidence about the membership of the estate.
 * - `unreachable`, `incomplete`, `complete` — RECOMPUTED from the merged
 *   schools. These three are not independent facts; the schema defines them
 *   as the slugs of the schools whose status matches and "false when either
 *   is non-empty". Carrying the held read's copies would leave the merged
 *   object stating one thing in `schools` and another beside it.
 * - `totals`, `bySource`, `months`, `outstanding` — KEPT FROM THE HELD READ,
 *   untouched. They are the four aggregates the narrowed read computes over
 *   the retried schools only. Nothing rules how two of them combine, and two
 *   of them could not be combined even with a rule: `outstanding.rows` is
 *   cut to the hundred most overdue and `months` is the server's own
 *   ordered series, so a concatenation could not reconstruct either. The
 *   consequence is deliberate and reported: a school that comes back on a
 *   retry gains its row and leaves the strip, but the KPI row and the three
 *   breakdown cards still exclude it until the whole read is taken again.
 * - `from`, `to` — kept; the narrowed read is for the same period, and the
 *   held read is what the figures on screen are for.
 */
export function mergeRetriedSchools(
  held: EstateRevenue,
  retried: EstateRevenue
): EstateRevenue {
  const fresh = new Map(retried.schools.map((school) => [school.slug, school]))
  const schools = held.schools.map((school) => fresh.get(school.slug) ?? school)
  const unreachable = schools
    .filter((school) => school.status === "unreachable")
    .map((school) => school.slug)
  const incomplete = schools
    .filter((school) => school.status === "incomplete")
    .map((school) => school.slug)

  return {
    ...held,
    schools,
    unreachable,
    incomplete,
    complete: unreachable.length === 0 && incomplete.length === 0,
  }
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
