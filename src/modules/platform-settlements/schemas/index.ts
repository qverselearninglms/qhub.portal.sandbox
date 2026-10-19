import { z } from "zod"

/**
 * Money, as this API sends it: an INTEGER in minor units (kobo), and freely
 * NEGATIVE — a refund line, or a month that nets backwards. Never a float,
 * never assumed to be positive.
 */
const minorAmount = z.number().int()

/**
 * The statuses a month moves through. The wire type is a plain string, so the
 * schemas keep it one; this is the list for a later surface to switch on.
 */
export const SETTLEMENT_STATUSES = [
  "DRAFT",
  "ISSUED",
  "REMITTED",
  "VOID",
] as const

/** Who carries the gateway fee. Also a plain string on the wire. */
export const GATEWAY_FEE_BEARERS = ["school", "qverse"] as const

/**
 * The month's totals. Every one of them is a SIGNED integer kobo amount —
 * there is no non-negative figure on this object.
 *
 * `catchall` keeps any key the server adds without a schema change, and types
 * it as the same signed integer.
 */
export const settlementFiguresSchema = z
  .object({
    /** Negative on a month whose refunds exceeded its collections. */
    grossMinor: minorAmount,
    gatewayFeeMinor: minorAmount,
    /** Follows gross: negative when the month ran backwards. */
    commissionMinor: minorAmount,
    /** Negative when the month nets backwards. */
    netMinor: minorAmount,
    /** Negative when a month is carried forward. */
    carriedMinor: minorAmount,
  })
  .catchall(minorAmount)

/**
 * One payment on the month.
 *
 * Permissive by design (`passthrough`): a field added server-side arrives on
 * the row rather than failing the parse of the whole statement.
 */
export const settlementLineSchema = z
  .object({
    paymentId: z.number(),
    paymentReference: z.string(),
    invoiceNumber: z.string(),
    payerName: z.string().nullable(),
    matricNumber: z.string().nullable(),
    /*
     * BOTH NULLABLE, because the server emits null for both —
     * `$row->fee_name === null ? null : …` on all three line reads
     * (RemittanceStatementLines.php:491-492, :826, :829). A fee deleted
     * after a payment was taken leaves the join with nothing to say, and the
     * statement still has to render the line.
     *
     * Declared non-null until now, and it never threw: responses in this
     * module are not parsed, so the schema is read by `z.infer` and nothing
     * else. That made it a lie in the TYPES rather than a crash — a surface
     * written against it would do `feeName.toUpperCase()` and fail at
     * runtime on a school with a deleted fee.
     */
    feeName: z.string().nullable(),
    settlementCategory: z.string().nullable(),
    eventAt: z.string(),
    late: z.string().nullable(),
    refund: z.boolean().optional(),
    invoiceAmountMinor: minorAmount,
    paidMinor: minorAmount,
    schoolShareMinor: minorAmount,
    gatewayFeeMinor: minorAmount,
    /**
     * UPPERCASE — 'SCHOOL' | 'QVERSE' | 'SPLIT' (FeeOwnership.php:71-80).
     * R3's hazard lives here: every canvas comparison is lowercase, and a
     * carried-across `=== "split"` matches nothing SILENTLY.
     */
    revenueOwner: z.string(),
    /**
     * QVERSE'S percentage of a split fee, not the school's — the canvas's
     * `schoolShare` is the other side of the same number
     * (RemittanceStatementLines.php:508). Null on every non-split line.
     */
    qverseSplitPct: z.number().int().nullable(),
    commissionBps: z.number().int(),
    commissionMinor: minorAmount,
    netMinor: minorAmount,
    payerBoreCharge: z.boolean().optional(),
  })
  .passthrough()

/** One month of settlement, as the read and all three acts return it. */
export const settlementStatementSchema = z.object({
  period: z.string(),
  status: z.string(),
  /** Composed server-side; rendered verbatim. */
  statusLabel: z.string(),
  reference: z.string().nullable(),
  carriedForward: z.boolean(),
  closedWithNothingToRemit: z.boolean(),
  closedNettingToZero: z.boolean(),
  /** True once issued: the figures are frozen. */
  pinned: z.boolean(),
  /** A composed history sentence. Rendered verbatim, never re-worded. */
  auditSentence: z.string().nullable(),
  gatewayFeeBearer: z.string(),
  remitTo: z.string().nullable(),
  payableTo: z.string().nullable(),
  shortName: z.string().nullable(),
  figures: settlementFiguresSchema,
  lines: z.array(settlementLineSchema),
  directPaid: z.array(z.record(z.string(), z.unknown())),
  /**
   * Every statement this month has had and WITHDRAWN, newest first.
   *
   * A SECOND LIST BESIDE THE MONTH. The month itself is read
   * `stillStands()` — a withdrawn row is not its statement and must never
   * answer for its status or its figures — so the history travels
   * separately rather than widening the same scope.
   *
   * `to` is who the withdrawal was emailed to; withdrawing queues the mail
   * and stamps the addresses, which is what lets the history line say that
   * somebody outside this console was told.
   */
  withdrawn: z.array(
    z
      .object({
        ref: z.string().nullable(),
        reason: z.string().nullable(),
        by: z.string().nullable(),
        at: z.string().nullable(),
        to: z.string().nullable(),
      })
      .passthrough()
  ),
  issuedAt: z.string().nullable(),
  issuedByName: z.string().nullable(),
  remittedAt: z.string().nullable(),
  remittedReference: z.string().nullable(),
})

/**
 * One row of the index — a SUMMARY, not a month.
 *
 * `RemittanceStatementMonths::all()` emits exactly these seven keys and
 * nothing else: no `lines`, no `figures`, no `payableTo`, no `remitTo`, no
 * `shortName`, no `pinned`, no `auditSentence`. It is a separate schema from
 * `settlementStatementSchema` rather than a partial of it because the repo
 * does not parse responses — a list typed as the full month would degrade
 * silently to wrong types at every call site instead of throwing.
 */
export const settlementStatementSummarySchema = z.object({
  period: z.string(),
  status: z.string(),
  /** Composed server-side — includes the line count. Rendered verbatim. */
  statusLabel: z.string(),
  carriedForward: z.boolean(),
  /**
   * Signed integer kobo. Computed live for a month with no issued statement,
   * so it is present and meaningful on a DRAFT row too.
   */
  netMinor: minorAmount,
  reference: z.string().nullable(),
  /** ISO, null until the month is issued. */
  issuedAt: z.string().nullable(),
})

/** The index: a bare array of summary rows, with no `{ data }` envelope. */
export const settlementStatementListSchema = z.array(
  settlementStatementSummarySchema
)

/** POST …/issue takes no body. */
export const issueStatementSchema = z.object({})

/**
 * POST …/remittance — the bank transfer reference.
 *
 * `TenantStatementService::REFERENCE_MAX = 60`, measured with `mb_strlen` on
 * the TRIMMED string: 60 characters, not 60 bytes. Trimming first is what
 * makes the client agree with the server on both ends — a whitespace-only
 * reference trims to empty and fails `min(1)` here, as the server refuses it
 * with STATEMENT_REFERENCE_REQUIRED.
 */
export const recordRemittanceSchema = z.object({
  reference: z.string().trim().min(1).max(60),
})

/** POST …/withdrawal — why the issued month is being withdrawn. */
export const withdrawStatementSchema = z.object({
  reason: z.string().min(1),
})

/**
 * POST …/payments/{payment}/refund — B100.3 §1.
 *
 * `amountMinor` IS KOBO AND THE DRAWN BOX IS NAIRA. The server's own
 * FormRequest says so in as many words — "`amountMinor` AND NOT `amount` …
 * The drawn control shows naira; the client converts" — and the canvas's
 * handler strips everything but digits (Settlements.dc.html:318), so a
 * figure that reaches here un-multiplied refunds a hundredth of what the
 * operator typed AND IS ACCEPTED SILENTLY. `koboFromNaira()` on the surface
 * is the one conversion; this schema is the floor under it.
 *
 * `min(1)` matches `required|integer|min:1`: there is no zero refund, and
 * the server answers SETTLEMENT_REFUND_AMOUNT_INVALID for one.
 */
export const recordStatementRefundSchema = z.object({
  amountMinor: z.number().int().min(1),
  reason: z.string().max(500).optional(),
})

/**
 * What the refund answers with — the WRITER'S shape, not a statement.
 *
 * The three other acts move a month and answer with the month; this records
 * a fact about one payment, and the statement's own figures do not move
 * until the refund is priced onto a month at read time.
 *
 * `status` IS ECHOED AS "COMPLETED" ON PURPOSE. The payment deliberately
 * does not move — PaymentService calls it "the one thing about this act
 * somebody will come looking for" — so a client reading this as "REFUNDED"
 * would be wrong.
 *
 * `recordedAt` IS NOT ISO-8601. It is `(string) $recorded->processed_at` off
 * a `datetime` cast, so it arrives as "2026-10-18 14:03:12"; a
 * `z.string().datetime()` here would reject every real answer.
 */
export const recordedRefundSchema = z
  .object({
    paymentId: z.number(),
    refundedMinor: minorAmount,
    status: z.string(),
    recordedAt: z.string(),
  })
  .passthrough()

/**
 * Every refusal this module can be handed, by the status it arrives as.
 *
 * A caller switches on the CODE and never on the message: the message is
 * composed server-side for the operator and is the sentence to show — there is
 * no client-side copy for any of these.
 */
export const SETTLEMENT_REFUSAL_CODES = [
  // 403 — four-eyes: this person may not perform this act on this statement.
  "STATEMENT_ISSUER_CANNOT_REMIT",
  "STATEMENT_ISSUER_CANNOT_VOID",
  "STATEMENT_VOIDER_CANNOT_REISSUE",
  "STATEMENT_ISSUER_CANNOT_REFUND",
  // 404 on the statements routes — and 422 on the two revenue routes, which
  //     validate the month they are handed rather than looking one up.
  "STATEMENT_PERIOD_INVALID",
  // 409
  "STATEMENT_MOVE_NOT_ALLOWED",
  "STATEMENT_MONTH_NOT_OVER",
  "STATEMENT_PREVIOUS_MONTH_NOT_ISSUED",
  "STATEMENT_LATER_MONTH_ISSUED",
  "STATEMENT_NOTHING_TO_REMIT",
  // 409 — the four the refund writer throws. They come from PaymentService
  //     as a raw HttpResponseException rather than through the controller's
  //     status map, which is why they are all one status and the four-eyes
  //     refusal above is 403. A code missing from this list makes
  //     `settlementRefusal()` answer null and drops the server's sentence
  //     for the generic fallback.
  "SETTLEMENT_REFUND_NOT_SETTLED",
  "SETTLEMENT_REFUND_ALREADY_RECORDED",
  "SETTLEMENT_REFUND_AMOUNT_INVALID",
  "SETTLEMENT_REFUND_EXCEEDS_PAYMENT",
  "STATEMENT_NO_REMIT_ACCOUNT",
  "STATEMENT_CHARGE_PAYER_UNKNOWN",
  "BURSARY_CONTACT_REQUIRED",
  // 422
  "STATEMENT_REFERENCE_REQUIRED",
  "STATEMENT_REFERENCE_TOO_LONG",
  "STATEMENT_VOID_REASON_REQUIRED",
  "STATEMENT_PIN_NOT_ALLOWED",
  "BURSARY_CONTACT_NAME_REQUIRED",
  "BURSARY_CONTACT_EMAIL_INVALID",
  // The estate revenue routes, appended rather than filed under the status
  // groups above because they are the only two codes that are not a
  // statement's.
  //
  // 409 — the CSV only: there is nothing to put in a file.
  "REVENUE_NO_SCHOOL_RESPONDED",
  // 422 — both revenue routes. The span is capped at 24 months.
  "REVENUE_RANGE_TOO_LONG",
] as const

/** The wire shape of a refusal: `{ message, error: { code } }`. */
export const settlementRefusalEnvelopeSchema = z.object({
  message: z.string(),
  error: z.object({ code: z.enum(SETTLEMENT_REFUSAL_CODES) }),
})

/* -------------------------------------------------------------------------
 * Estate revenue — GET /platform/settlements/revenue and …/revenue/csv
 * ---------------------------------------------------------------------- */

/** A month as both routes take it and as the response echoes it: `YYYY-MM`. */
export const revenuePeriodSchema = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/)

/**
 * The query both revenue routes take.
 *
 * `to` is left off rather than filled in: the server defaults it to `from`,
 * and a client that copies the default owns a rule the server already owns.
 *
 * `schools[]` is a RETRY parameter, not a filter — it narrows the read to
 * exactly those schools so a caller can merge the answer into a read it
 * already holds. Absent means every school.
 *
 * An EMPTY array is refused here, and that is a deliberate departure from the
 * wire contract, where present-but-empty means no school at all. Axios drops
 * an empty array from the query string entirely (verified against axios
 * 1.14.0: `{ schools: [] }` serialises to nothing), so the request that would
 * actually leave the client carries no `schools[]` and the server reads it as
 * EVERY school — the exact opposite of what the caller asked, and an
 * estate-wide fan-out at that. There is no query-string spelling of an empty
 * PHP array to send instead, so the degenerate retry is refused at the
 * boundary rather than inverted on the wire.
 */
export const estateRevenueQuerySchema = z.object({
  from: revenuePeriodSchema,
  to: revenuePeriodSchema.optional(),
  schools: z.array(z.string().min(1)).min(1).optional(),
})

/**
 * The CSV takes no `schools[]`, deliberately — it is the whole estate or
 * nothing. `.omit()` rather than a second literal object so the two queries
 * cannot drift apart, and so a caller that hands the CSV a narrowed query
 * has the slugs STRIPPED here rather than silently sent.
 */
export const estateRevenueCsvQuerySchema = estateRevenueQuerySchema.omit({
  schools: true,
})

/**
 * What became of one school's read.
 *
 * `unreachable` and `incomplete` are two different kinds of missing and are
 * never to be merged: a school whose database did not open may be worth
 * retrying, a school that answered but could not be priced will fail
 * identically for ever.
 */
export const REVENUE_SCHOOL_STATUSES = [
  "ok",
  "unreachable",
  "incomplete",
] as const

/**
 * Identity — present whatever became of the read.
 *
 * `readAt` is on EVERY row, including the two kinds that carry no figures:
 * it is stamped per school immediately before that school is read, so a
 * school that did not respond still carries the moment it was tried. That is
 * what makes B102 §4's retry a merge rather than a replacement — "results
 * merge into the current read, KEEPING EACH SCHOOL'S OWN READ TIME" — and it
 * is the only field §C4's "Read 14 Oct, 14:22" and "last tried {HH:mm}" can
 * be read from.
 *
 * An ISO 8601 moment, not a day: both halves of that sentence are drawn.
 */
const revenueSchoolIdentity = z.object({
  slug: z.string(),
  name: z.string(),
  shortName: z.string(),
  readAt: z.string(),
})

/**
 * Money is only on a school that answered. Modelled as a discriminated union
 * rather than three nullable numbers beside a string: `status === "ok"` then
 * narrows the figures to present, and nothing else does.
 */
export const answeredRevenueSchoolSchema = z.object({
  ...revenueSchoolIdentity.shape,
  status: z.literal("ok"),
  /** Signed: negative on a school whose gateway fees outran its commission. */
  qverseRevenueMinor: minorAmount,
  owedToSchoolMinor: minorAmount,
  remittedMinor: minorAmount,
})

/** The figures a school that did not answer carries: all three null. */
const unpricedSchoolFigures = {
  qverseRevenueMinor: z.null(),
  owedToSchoolMinor: z.null(),
  remittedMinor: z.null(),
}

/** The database did not open. Worth retrying. */
export const unreachableRevenueSchoolSchema = z.object({
  ...revenueSchoolIdentity.shape,
  status: z.literal("unreachable"),
  ...unpricedSchoolFigures,
})

/** It answered and could not be priced. Retrying changes nothing. */
export const incompleteRevenueSchoolSchema = z.object({
  ...revenueSchoolIdentity.shape,
  status: z.literal("incomplete"),
  ...unpricedSchoolFigures,
})

export const estateRevenueSchoolSchema = z.discriminatedUnion("status", [
  answeredRevenueSchoolSchema,
  unreachableRevenueSchoolSchema,
  incompleteRevenueSchoolSchema,
])

/**
 * The headline. Null on the whole response when NO school answered — never
 * an object of zeros, because "nobody answered" and "they answered nothing"
 * are different facts and only one of them is worth showing.
 */
export const estateRevenueTotalsSchema = z.object({
  qverseRevenueMinor: minorAmount,
  owedToSchoolMinor: minorAmount,
  remittedMinor: minorAmount,
  discountsGivenMinor: minorAmount,
})

/** One fee's contribution to the headline. */
export const estateRevenueFeeSourceSchema = z.object({
  feeName: z.string(),
  revenueOwner: z.string(),
  minor: minorAmount,
  payments: z.number().int(),
})

/**
 * Where the headline came from. It reconciles:
 *
 *   Σ fees.minor + commissionMinor − gatewayAbsorbedMinor
 *     === totals.qverseRevenueMinor
 *
 * `gatewayOnQverseOwnMinor` is a DISCLOSURE and is deliberately outside that
 * identity — it is the fee Qverse pays on its own money, reported but not
 * deducted. `qverseRevenueFromSource()` in the module root computes the left
 * side; subtracting the disclosure from it breaks the identity.
 */
export const estateRevenueBySourceSchema = z.object({
  fees: z.array(estateRevenueFeeSourceSchema),
  commissionMinor: minorAmount,
  gatewayAbsorbedMinor: minorAmount,
  gatewayOnQverseOwnMinor: minorAmount,
})

/** One month of the trend. */
export const estateRevenueMonthSchema = z.object({
  period: z.string(),
  collectedMinor: minorAmount,
})

/** The three states an open invoice is in. Closed invoices are not listed. */
export const OUTSTANDING_INVOICE_STATUSES = [
  "PENDING",
  "PARTIALLY_PAID",
  "OVERDUE",
] as const

/** One open invoice, carrying the school it belongs to. */
export const outstandingInvoiceRowSchema = z.object({
  invoiceNumber: z.string(),
  studentName: z.string().nullable(),
  matricNumber: z.string().nullable(),
  feeName: z.string(),
  status: z.enum(OUTSTANDING_INVOICE_STATUSES),
  dueDate: z.string().nullable(),
  outstandingMinor: minorAmount,
  slug: z.string(),
  schoolName: z.string(),
  schoolShortName: z.string(),
})

/**
 * What is still owed.
 *
 * `count` is NOT `rows.length`. It counts every open invoice in the estate,
 * while `rows` is capped at 100 on the JSON read; `everyRow` is true only on
 * the CSV's uncapped read. A caller needs both numbers to say "showing N of
 * M", and `outstandingTally()` in the module root is the way to get them
 * under names that cannot be mistaken for each other.
 *
 * `rows` ARRIVES MOST-OVERDUE-FIRST, and that is a server guarantee rather
 * than an accident of insertion: B105 §C2 ruled the order, and the API
 * applies it twice — once in each tenant's own query, so the per-school cut
 * keeps the right invoices, and again when the estate's rows are merged.
 *
 * Worth stating here because the card's footer CLAIMS it ("Showing the N
 * most overdue of M"), and a client cannot verify it: the payload is
 * already cut, so re-sorting would only reshuffle the hundred the server
 * chose and could never recover one it left out. Do not add a client-side
 * comparator — if the order is ever wrong, it is wrong upstream.
 */
export const estateOutstandingSchema = z.object({
  totalMinor: minorAmount,
  count: z.number().int(),
  rows: z.array(outstandingInvoiceRowSchema),
  everyRow: z.boolean(),
})

/**
 * The estate read.
 *
 * Four of its members are nullable, and null means "no school answered" — it
 * never means zero. They are not to be defaulted to `{}` or `[]` anywhere:
 * an empty `months` array is a range nobody collected in, a null `months` is
 * a range nobody could be asked about.
 *
 * `unreachable` and `incomplete` repeat the slugs of the schools in
 * `schools` whose status matches, as two separate lists; `complete` is false
 * when either is non-empty.
 */
export const estateRevenueSchema = z.object({
  from: z.string(),
  to: z.string(),
  complete: z.boolean(),
  schools: z.array(estateRevenueSchoolSchema),
  totals: estateRevenueTotalsSchema.nullable(),
  bySource: estateRevenueBySourceSchema.nullable(),
  /** Newest first, as the server orders it. Rendered in the order given. */
  months: z.array(estateRevenueMonthSchema).nullable(),
  outstanding: estateOutstandingSchema.nullable(),
  /** Slugs whose database did not open. The retryable kind. */
  unreachable: z.array(z.string()),
  /** Slugs that answered and could not be priced. Retrying changes nothing. */
  incomplete: z.array(z.string()),
})
