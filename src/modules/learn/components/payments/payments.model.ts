import { formatNaira } from "@/modules/fee-management/components/shared/currency-display"
import type { InvoiceStatus } from "@/modules/fee-management/types"

/**
 * WHAT THE STUDENT PAYMENTS LIST SHOWS — the drawn screen, as data.
 *
 * `/learn → Payments` is authorised as a direct build of the student app's
 * Payments page (B121 README:1758: "The student app's Payments page (and its
 * pay dialog) IS the design for /learn → Payments — you're authorised to build
 * it as drawn"). The legacy `/student/fees` tree is retired and redirects here
 * once this ships.
 *
 * This file is the arithmetic and the vocabulary; the view draws it. Kept apart
 * because every interesting decision below is testable without a browser, and
 * because one of them is a trap.
 *
 * ===================================================================
 * THE CANVAS NAMES FOUR STATUSES. THE API RETURNS SIX, TWO RENAMED.
 * ===================================================================
 * The drawn chip reads `full ? "PAID" : over ? "OVERDUE" : part ? "PART-PAID"
 * : "DUE"`. The API's enum is PENDING · PARTIALLY_PAID · PAID · OVERDUE ·
 * CANCELLED · WAIVED. So:
 *
 *   drawn "DUE"       is the API's PENDING
 *   drawn "PART-PAID" is the API's PARTIALLY_PAID
 *   CANCELLED and WAIVED are not drawn at all
 *
 * Lifting the drawn strings as if they were statuses would produce two chips
 * that never render and two statuses that fall through to nothing. A canvas is
 * the spec for the WORDS, never for the field that fills them.
 *
 * WAIVED AND CANCELLED NOW HAVE CHIPS — B122, in answer to the question this
 * file raised. WAIVED is GOOD-toned, the same as PAID, deliberately: "for the
 * student it's a settled, favourable outcome, a debt they no longer carry."
 * CANCELLED is MUTED "because the invoice shouldn't have existed."
 *
 * Their SUB-LINES are not built, and the reason is data rather than taste.
 * B122 draws "waived by the school {date} · {reason} · nothing to pay", and
 * the invoice response carries none of it: the date is stored on the
 * invoice-adjustment row's `created_at` but not projected, the reason may be
 * that row's `label` and needs checking, and the staff surfaces' "by {actor}"
 * has no column at all. So the chips ship and the sub-lines wait on the API,
 * which B122 itself allows for — "if it's absent, drop that clause".
 *
 * The arithmetic was never open, and B122 confirms it: "Open, counted as
 * debt: OVERDUE, PARTIALLY_PAID, PENDING, in the legacy sort order. There's
 * one truth, and it's yours."
 */

/** Every chip, in the canvas's own words. */
export type DrawnStatus =
  | "PAID"
  | "OVERDUE"
  | "PART-PAID"
  | "DUE"
  | "WAIVED"
  | "CANCELLED"

/**
 * How a chip reads.
 *
 * `good` is PAID's tone and WAIVED shares it on purpose (B122). `mute` is
 * CANCELLED's, for an invoice that should not have existed. The view maps
 * these onto its own tokens; naming them here keeps the REASON beside the
 * status rather than buried in a class name.
 */
export type ChipTone = "good" | "warn" | "due" | "mute"

/**
 * The statuses that are a debt.
 *
 * Taken from the legacy list rather than invented here — `my-fees-list.tsx:51`
 * already sorts on `["OVERDUE", "PARTIALLY_PAID", "PENDING"]`, so this
 * codebase has already decided which rows are money owed, and a second answer
 * would be a second truth. PAID is settled; CANCELLED and WAIVED are not
 * debts, which is why they can be excluded from the sums without waiting on
 * the chip question.
 */
export const OWED: readonly InvoiceStatus[] = [
  "OVERDUE",
  "PARTIALLY_PAID",
  "PENDING",
]

/** Statuses that are not a bill at all, and so belong in no total. */
const NOT_A_BILL: readonly InvoiceStatus[] = ["CANCELLED", "WAIVED"]

/**
 * The chip for one invoice, or null where the canvas draws none.
 *
 * ORDER IS NOT PRECEDENCE HERE, and that is worth saying because the canvas's
 * expression reads like it is. Its `full ? ... : over ? ...` chain is
 * evaluating DERIVED booleans — "is it fully paid", "is it past due" — over a
 * row that carries no status of its own. Our rows DO carry one, already
 * resolved by the server, so the mapping is one-to-one and an invoice that is
 * both overdue and part-paid arrives as exactly one of them. Re-deriving the
 * chain here would second-guess the server and could disagree with it.
 */
export function drawnStatus(status: InvoiceStatus): DrawnStatus | null {
  switch (status) {
    case "PAID":
      return "PAID"
    case "OVERDUE":
      return "OVERDUE"
    case "PARTIALLY_PAID":
      return "PART-PAID"
    case "PENDING":
      return "DUE"
    // B122. Both settled, and neither owes anything.
    case "WAIVED":
      return "WAIVED"
    case "CANCELLED":
      return "CANCELLED"
  }
}

/**
 * The tone a chip carries.
 *
 * WAIVED reads as good and not as a warning, which is the whole point of
 * B122's ruling on it: a student seeing a cautionary colour against a debt
 * that was forgiven would read it as a problem.
 */
export function chipTone(status: DrawnStatus): ChipTone {
  switch (status) {
    case "PAID":
    case "WAIVED":
      return "good"
    case "OVERDUE":
      return "warn"
    case "DUE":
    case "PART-PAID":
      return "due"
    case "CANCELLED":
      return "mute"
  }
}

export function isOwed(status: InvoiceStatus): boolean {
  return OWED.includes(status)
}

/** The fields this screen reads. A subset, so a test needs no whole invoice. */
export interface PayableInvoice {
  id: number
  invoiceNumber: string
  feeType: { name: string }
  amount: string
  amountPaid: string
  dueDate: string
  status: InvoiceStatus
  session: { name: string } | null
}

/**
 * Money in KOBO, as an integer.
 *
 * `amount` and `amountPaid` arrive as decimal STRINGS — the API serialises a
 * Decimal that way — and summing them as floats drifts: 0.1 + 0.2 is famously
 * not 0.3, and a fee list is exactly a column of two-decimal numbers being
 * added up. Rounding to minor units first keeps every total exact, which
 * matters because the number drawn largest on this screen is what a student
 * believes they owe.
 */
function kobo(amount: string): number {
  return Math.round(Number(amount) * 100)
}

function naira(fromKobo: number): string {
  return formatNaira(fromKobo / 100)
}

export interface PaymentsSummary {
  /** The big figure: what is still owed. */
  owed: string
  /** "₦45,000.00 paid" */
  paidLine: string
  /** "of ₦120,000.00" */
  totalLine: string
  /** The session the card is headed with, or null when nothing names one. */
  session: string | null
  /** True when there is nothing to pay — the card's settled state. */
  allPaid: boolean
}

/**
 * The summary card: "Outstanding · {session}", the figure, "{paid} paid",
 * "of {total}".
 *
 * The canvas computes `owed = total - paidSum`, `paidLine = N(paidSum) + "
 * paid"` and `totalLine = "of " + N(total)`, and those three are lifted
 * literally.
 *
 * CANCELLED AND WAIVED INVOICES ENTER NEITHER SUM. A bill that was withdrawn
 * is not part of what a student owes, and counting its payments would credit
 * them for settling something nobody is charging. That follows from OWED above
 * rather than from the drawing.
 */
export function summarise(
  invoices: readonly PayableInvoice[]
): PaymentsSummary {
  const billed = invoices.filter((i) => !NOT_A_BILL.includes(i.status))

  const totalKobo = billed.reduce((sum, i) => sum + kobo(i.amount), 0)
  const paidKobo = billed.reduce((sum, i) => sum + kobo(i.amountPaid), 0)
  // Never negative: an overpayment is the bursary's to resolve, and a card
  // reading "-₦2,000.00 outstanding" would tell a student the school owes them.
  const owedKobo = Math.max(0, totalKobo - paidKobo)

  return {
    owed: naira(owedKobo),
    paidLine: `${naira(paidKobo)} paid`,
    totalLine: `of ${naira(totalKobo)}`,
    // The first session named by any bill. A student's open invoices belong to
    // one session in practice, and picking the first keeps the heading honest
    // without inventing a joined label for a case nobody has drawn.
    session: billed.find((i) => i.session !== null)?.session?.name ?? null,
    allPaid: owedKobo === 0,
  }
}

export interface PaymentRow {
  id: number
  /** The fee's name — what the row is for. */
  name: string
  /** The invoice number beneath it. */
  sub: string
  amount: string
  status: DrawnStatus | null
  /** "₦20,000.00 of ₦50,000.00 paid", only where part of it is paid. */
  partLine: string | null
  dueDate: string
}

/**
 * The rows: debts first, then everything settled.
 *
 * Debts keep the legacy list's order — soonest due first
 * (`my-fees-list.tsx:49-56`) — so a student moving between the two surfaces
 * during the cut-over does not meet two different orderings of the same money.
 *
 * SETTLED ROWS SORT NEWEST FIRST, which is B122 and a change from what this
 * shipped with. It is the right way round for each group and they are
 * opposites: an unpaid bill matters most when it falls due soonest, and a
 * settled one matters most when it happened most recently. One ascending
 * sort across both would have buried this term's receipts under first-year
 * ones.
 */
export function rows(invoices: readonly PayableInvoice[]): PaymentRow[] {
  return [...invoices]
    .sort((a, b) => {
      const owedFirst = Number(isOwed(b.status)) - Number(isOwed(a.status))
      if (owedFirst !== 0) return owedFirst

      const at = new Date(a.dueDate).getTime()
      const bt = new Date(b.dueDate).getTime()

      return isOwed(a.status) ? at - bt : bt - at
    })
    .map((invoice) => {
      const paid = kobo(invoice.amountPaid)
      const full = kobo(invoice.amount)

      return {
        id: invoice.id,
        name: invoice.feeType.name,
        sub: invoice.invoiceNumber,
        amount: naira(full),
        status: drawnStatus(invoice.status),
        // Drawn only where something is paid and something is left. A fully
        // paid row already says PAID, and a row with nothing paid has no part
        // to report.
        partLine:
          paid > 0 && paid < full
            ? `${naira(paid)} of ${naira(full)} paid`
            : null,
        dueDate: invoice.dueDate,
      }
    })
}

/**
 * The invoice "Pay next due" acts on: the soonest-due debt.
 *
 * Null when nothing is owed, which is the state the button is absent in.
 */
export function nextDue(
  invoices: readonly PayableInvoice[]
): PayableInvoice | null {
  const owed = invoices
    .filter((i) => isOwed(i.status))
    .sort(
      (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    )

  return owed[0] ?? null
}
