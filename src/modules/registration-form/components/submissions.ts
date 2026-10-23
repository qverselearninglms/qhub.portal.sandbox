import { naira } from "../public/money"
import { publishedAtLine } from "./publish-tab"

/**
 * WHO HAS REGISTERED — S9A.10, canvas `Registration Form Builder.dc.html`
 * markup `:351-391`, view model `:576-589`.
 *
 * ===================================================================
 * THE FIGURES ARRIVE IN MINOR UNITS, AND THE OTHER MONEY FILE IN THIS
 * MODULE TAKES MAJOR ONES
 * ===================================================================
 * `public/money.ts` exists because the PUBLIC reads serve naira as a decimal
 * string. This staff read does not: `feesPaidMinor`, `feesTotalMinor`,
 * `outstandingMinor`, `collectedMinor` and `amountMinor` are all kobo, which
 * is the convention everywhere the registry's own surfaces carry money.
 *
 * Passing one payload to the other module's formatter draws ₦75 where ₦7,500
 * is owed and nothing fails, because both arguments are numbers and both
 * answers look like money. So the division happens ONCE, here, named for the
 * units it takes.
 *
 * ===================================================================
 * THE DESTINATION VALUES ARE UPPERCASE ON THE WIRE
 * ===================================================================
 * The canvas compares `i.dest === "school"` against its own lowercase store.
 * Production serves `FeeOwnership::DEST_SCHOOL`, which is `'SCHOOL'` — so a
 * transcribed comparison would have been false for every invoice and every
 * line would have read "paid to Qverse", including the school's own fees.
 * The canvas is the spec for the WORDS; the server is the spec for the data.
 */

/** One row of the list, as `RegistrationSubmissionsRead::rows()` serves it. */
export type SubmissionRow = {
  id: number
  reference: string
  name: string
  matric: string
  programme: string
  submittedAt: string | null
  status: string
  feesPaidMinor: number
  feesSettledMinor: number
  feesTotalMinor: number
}

/** The four figures above the list. */
export type SubmissionsSummary = {
  submitted: number
  complete: number
  awaiting: number
  outstandingMinor: number
  collectedMinor: number
}

/** What each chip says, counted over the search but not over the filter. */
export type SubmissionCounts = {
  all: number
  wait: number
  done: number
}

export type SubmissionsRead = {
  rows: SubmissionRow[]
  summary: SubmissionsSummary
  counts: SubmissionCounts
}

/** One invoice the registration raised. */
export type SubmissionInvoice = {
  invoiceNumber: string
  name: string
  amountMinor: number
  destination: string
  status: string
}

/** The answers under the step that asked them. */
export type SubmissionGroup = {
  title: string
  rows: { label: string; value: string }[]
}

export type SubmissionDetail = {
  id: number
  reference: string
  name: string
  matric: string
  submittedAt: string | null
  status: string
  formVersion: number
  contractVersion: number | null
  invoices: SubmissionInvoice[]
  groups: SubmissionGroup[]
}

/** The filter keys the API validates — `in:all,wait,done`. */
export type SubmissionFilter = "all" | "wait" | "done"

/**
 * A figure in kobo, drawn in naira.
 *
 * SEE THE FILE DOCBLOCK. The division is the whole reason this is a named
 * function rather than a call to the neighbour.
 */
export function nairaFromMinor(minor: number): string {
  if (!Number.isFinite(minor)) {
    return ""
  }

  return naira(minor / 100)
}

/** The three chips, in the canvas's order (`:579`). */
export const SUBMISSION_FILTERS: { key: SubmissionFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "wait", label: "Awaiting payment" },
  { key: "done", label: "Complete" },
]

export const SUBMISSION_SEARCH_PLACEHOLDER = "Search name, matric or reference"
export const SUBMISSION_EXPORT = "Export CSV"
export const SUBMISSION_EMPTY = "No submissions match."
export const SUBMISSION_INVOICES_HEADING = "Invoices raised"

/** The six column heads (`:363`), in the canvas's own casing. */
export const SUBMISSION_COLUMNS = [
  "REFERENCE",
  "STUDENT",
  "PROGRAMME",
  "FEES",
  "SUBMITTED",
  "STATUS",
]

export type SubmissionKpi = {
  label: string
  value: string
  sub: string
}

/**
 * The four figures (`:578`).
 *
 * THE SESSION IS THE FIRST ONE'S SUB-LINE, and it is the DRAFT's session —
 * the canvas's `T.session`. It is not part of the submissions read, so it is
 * passed in rather than guessed; a caller without one draws nothing there
 * rather than an empty "·".
 *
 * "{N} OUTSTANDING" IS NOT TOTAL-MINUS-PAID. The server sums what is not
 * SETTLED, and settled is PAID, WAIVED and CANCELLED — a waived fee was
 * collected from nobody and is owed by nobody. The canvas's own `dueSum`
 * counts everything not PAID, which would bill a school's KPI for fees it
 * forgave.
 */
export function submissionKpis(
  summary: SubmissionsSummary,
  session: string
): SubmissionKpi[] {
  return [
    {
      label: "Submitted",
      value: String(summary.submitted),
      sub: session.trim(),
    },
    {
      label: "Complete",
      value: String(summary.complete),
      sub: "all fees paid",
    },
    {
      label: "Awaiting payment",
      value: String(summary.awaiting),
      sub: `${nairaFromMinor(summary.outstandingMinor)} outstanding`,
    },
    {
      label: "Collected on submit",
      value: nairaFromMinor(summary.collectedMinor),
      sub: "registration-step fees",
    },
  ]
}

export type SubmissionChip = {
  key: SubmissionFilter
  label: string
  active: boolean
  color: string
  background: string
  border: string
  fontWeight: number
}

/** The chips with their counts (`:579`), and the canvas's active/inactive pair. */
export function submissionChips(
  active: SubmissionFilter,
  counts: SubmissionCounts
): SubmissionChip[] {
  return SUBMISSION_FILTERS.map((filter) => {
    const on = filter.key === active

    return {
      key: filter.key,
      label: `${filter.label} · ${counts[filter.key]}`,
      active: on,
      // `ch()` (`:413`) verbatim: the active chip is the accent SOFT ground
      // with the accent border and ordinary text, not accent-coloured text —
      // and the inactive one is `--panel`, not transparent.
      color: on ? "var(--txt)" : "var(--txt2)",
      background: on ? "var(--accent-soft)" : "var(--panel)",
      border: on ? "var(--accent-brd)" : "var(--line-strong)",
      fontWeight: on ? 600 : 500,
    }
  })
}

export type SubmissionStatusChip = {
  text: string
  color: string
  background: string
}

/**
 * The status pill (`:582`).
 *
 * COMPLETE IS THE ONLY POSITIVE STATE and everything else reads as awaiting
 * payment, which is the canvas's own `done ? … : …` — the server's two
 * statuses are COMPLETE and AWAITING_PAYMENT, and drawing the raw value
 * would show the underscore.
 */
export function submissionStatusChip(status: string): SubmissionStatusChip {
  const done = status === "COMPLETE"

  return {
    text: done ? "COMPLETE" : "AWAITING PAYMENT",
    color: done ? "var(--accent)" : "var(--warn)",
    background: done ? "var(--accent-soft)" : "var(--warn-bg)",
  }
}

export type SubmissionRowView = {
  id: number
  reference: string
  name: string
  matric: string
  programme: string
  fees: string
  when: string
  status: SubmissionStatusChip
}

/**
 * One row as the table draws it (`:582`).
 *
 * "NONE" RATHER THAN "₦0 / ₦0" when nothing was billed, which is the
 * canvas's `tot ? … : "None"` and a real state: a school on a contract with
 * no registration fee raises nothing at all.
 *
 * PAID OVER TOTAL, not paid over outstanding. The two figures a registrar
 * compares are what came in and what the registration costs.
 */
export function submissionRowView(row: SubmissionRow): SubmissionRowView {
  return {
    id: row.id,
    reference: row.reference,
    name: row.name,
    matric: row.matric,
    programme: row.programme,
    fees:
      row.feesTotalMinor > 0
        ? `${nairaFromMinor(row.feesPaidMinor)} / ${nairaFromMinor(row.feesTotalMinor)}`
        : "None",
    when: publishedAtLine(row.submittedAt),
    status: submissionStatusChip(row.status),
  }
}

/**
 * The line under the name in the detail (`:586`).
 *
 * THE CONTRACT CLAUSE IS DROPPED WHEN NOTHING WAS BILLED rather than drawn
 * as "contract v0". The server serves null for a registration that raised no
 * invoice, and v0 is not a version that exists.
 */
export function submissionDetailLine(detail: SubmissionDetail): string {
  const parts = [
    detail.reference,
    detail.matric,
    `submitted ${publishedAtLine(detail.submittedAt)}`,
    `form v${detail.formVersion}`,
  ]

  if (detail.contractVersion !== null) {
    parts.push(`contract v${detail.contractVersion}`)
  }

  return parts.filter((part) => part.trim() !== "").join(" · ")
}

export type SubmissionInvoiceView = {
  name: string
  line: string
  amount: string
  status: string
  color: string
}

/**
 * One invoice line (`:588`).
 *
 * THE DESTINATION SENTENCE NAMES THE SCHOOL BOTH WAYS — "paid to {short}
 * directly" or "paid to Qverse for {short}" — because which one it is decides
 * who the registrar chases for the money.
 *
 * The comparison is against the UPPERCASE wire value; see the file docblock.
 */
export function submissionInvoiceView(
  invoice: SubmissionInvoice,
  short: string
): SubmissionInvoiceView {
  const toSchool = invoice.destination === "SCHOOL"
  const paid = invoice.status === "PAID"

  return {
    name: invoice.name,
    line: `${invoice.invoiceNumber} · ${
      toSchool ? `paid to ${short} directly` : `paid to Qverse for ${short}`
    }`,
    amount: nairaFromMinor(invoice.amountMinor),
    status: invoice.status,
    color: paid ? "var(--accent)" : "var(--warn)",
  }
}

/**
 * The exported file's name, as the server names it.
 *
 * ===================================================================
 * AN UNDERSCORED SLUG IS THE REASON THIS NORMALISES
 * ===================================================================
 * The server composes `Str::slug($form->slug) ?: 'school'`, and Laravel's
 * `Str::slug` turns every run of non-alphanumerics into a single dash. A
 * client that joined the raw slug would name the file
 * `fed_poly-registrations.csv` where the server's own
 * `Content-Disposition` says `fed-poly-registrations.csv`.
 *
 * `fed_poly` is not hypothetical: `registrationDisplayUrl`'s docblock names
 * it as the slug whose hostname label needs normalising, which is the same
 * class of slug.
 *
 * THE SERVER'S HEADER IS STILL THE AUTHORITY. This exists because a blob
 * read cannot see it (see `exportSubmissions`), not because the client gets
 * to decide.
 */
export function submissionsFilename(slug: string): string {
  const normalised = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return `${normalised === "" ? "school" : normalised}-registrations.csv`
}

/**
 * What the export says when it lands (`:584`).
 *
 * ===================================================================
 * "1 REGISTRATIONS" IS THE CANVAS'S OWN GRAMMAR, AND IT IS LIFTED
 * ===================================================================
 * `this.say(st.subs.length + " registrations exported · logged")` has no
 * singular form, so a school with one registration reads "1 registrations
 * exported". Transcribed rather than quietly fixed, because the copy is
 * Claude Design's and a pluralisation invented here would be a second
 * authority on the sentence.
 *
 * OPEN WITH DESIGN, together with the same shape elsewhere in this bundle.
 * When it is answered this is the one place that changes.
 */
export function submissionsExportedToast(count: number): string {
  return `${count} registrations exported · logged`
}
