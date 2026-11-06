import type { Chip } from "./feeContractChips"

/**
 * §7 · REDUCTIONS, REFUNDS & INSTALMENTS — `Fee Contract Setup.dc.html`
 * `:259-275`.
 *
 * ===================================================================
 * ONE OF THE TWO SECTIONS THE EDITOR DID NOT HAVE
 * ===================================================================
 * The canvas numbers eight sections. Six shipped; this one and §0 (APPLIES
 * TO) did not — and the API was not the reason. `FeeContractSnapshot` has
 * been serving `refundPolicy`, `refundDays`, `invoiceGrouping`,
 * `allowsWaivers`, `allowsCodes` and `allowsInstalments` to this very pane,
 * and three of those were unwritable until B167's work added their rules.
 *
 * THE DERIVATIONS LIVE HERE AND NOT IN THE MARKUP, which is this module's
 * own convention (`feeContractChips`, `feeContractChecks`,
 * `feeContractScope`): every rule the section applies can then be named in a
 * test, and the editor stays a lift.
 *
 * ===================================================================
 * THREE TOGGLES, NOT THE DRAWN FOUR
 * ===================================================================
 * `:505-510` draws four. Three map onto columns that ship. The fourth, "Part
 * payments", has no column at all and no stated representation for "off" —
 * the obvious reading is `part_min_bps = 10000`, but `WHOLE_BPS` is used only
 * as a denominator in `FeePartPayment`, never as a sentinel, and the drawn
 * chips top out at 75%, so the control cannot reach the value that reading
 * needs. Whether a student may part-pay is not a thing to infer from an
 * unstated convention, so it is held and written down in the API repo's
 * `DEFERRED_BACKLOG.md` rather than guessed.
 *
 * The percentage chips ship WITHOUT that gate. `part_min_bps` always holds a
 * value, so they always have something to set, and drawing them ungated is a
 * smaller departure than inventing the boolean they were gated on.
 */

/** `:506` — the waivers row, verbatim. */
export const WAIVERS_LABEL = "Waivers & scholarships"

export const WAIVERS_SUB =
  "The bursary can reduce or clear this fee for a named student, with a " +
  "reason. Recorded as a discount, never a deletion."

/** `:507` — the codes row. Its second sentence turns on whose money this is. */
export const CODES_LABEL = "Discount codes"

/**
 * "Codes issued in the console. Each code says whose money it gives away — a
 * code can't cut {a school's|Qverse's} share."
 *
 * THE CLAUSE NAMES THE OTHER SIDE, which is what makes it a warning rather
 * than a truism: a Qverse-owned fee's codes cannot cut the SCHOOL's share,
 * and a school-owned fee's cannot cut QVERSE's. Reading `revenue_owner` the
 * wrong way round would turn the sentence into a statement nobody needed.
 */
export function codesSub(revenueOwner: string): string {
  const whose =
    revenueOwner.toLowerCase() === "qverse" ? "a school's" : "Qverse's"

  return (
    "Codes issued in the console. Each code says whose money it gives away " +
    `— a code can't cut ${whose} share.`
  )
}

/** `:508` — the instalment row, which names where the plans are set. */
export const INSTALMENTS_LABEL = "Instalment plans"

export function instalmentsSub(short: string): string {
  return (
    `Students can split it using ${short}'s instalment plans ` +
    "(Instalments → Plan settings)."
  )
}

/**
 * `:510` — WHAT A FORM-RAISED FEE SAYS INSTEAD.
 *
 * A fee raised by the registration form is paid in full (B76), so the
 * instalment row is drawn with " · not available" appended and this sentence
 * under it, and its knob is inert. The canvas applies the same treatment to
 * the Part payments row; only the instalment half of that is lifted, since
 * the other row is held.
 *
 * THE LABEL IS THE TOGGLE'S OWN PLUS A SUFFIX, not a different label, so the
 * row still reads as the thing it is.
 */
export const NOT_AVAILABLE_SUFFIX = " · not available"

export const PAID_IN_FULL_SUB =
  "Fees raised by the registration form are paid in full (B76). Instalment " +
  "plans apply to fees raised later — tuition, hostel."

/** The trigger value that makes a fee a registration-form fee. */
export const FORM_TRIGGER = "form"

export function raisedByTheForm(trigger: string | null): boolean {
  return trigger === FORM_TRIGGER
}

/**
 * One toggle row, as the section draws it.
 *
 * `available: false` is `:510`'s state — drawn, off, and inert. NOT merely
 * `on: false`: a row an operator can still press would store a term the
 * server honours on a fee that is paid in full anyway, and the sub-line
 * explaining why would be sitting under a control that contradicted it.
 */
export type ToggleRow = {
  key: "waivers" | "codes" | "instalments"
  label: string
  sub: string
  on: boolean
  available: boolean
}

/**
 * The three rows, in the canvas's order.
 *
 * `allowsInstalments` IS SHOWN AS DRAWN EVEN ON A FORM FEE — off, with the
 * reason — rather than reporting the stored value. The stored value may be
 * true on a fee whose trigger was changed to `form` afterwards, and drawing
 * it true would promise instalments on a fee that cannot have them.
 */
export function toggleRows(
  fee: {
    allowsWaivers: boolean
    allowsCodes: boolean
    allowsInstalments: boolean
    revenueOwner: string
    /*
     * THE READ CALLS IT `raisedWhen`, not `trigger`. The WRITE's key is
     * `trigger` (it maps to `raised_when` server-side), and taking the write's
     * name here would read `undefined` off every fee — the shape this pane
     * actually holds is the read's.
     */
    raisedWhen: string | null
  },
  short: string
): ToggleRow[] {
  const byForm = raisedByTheForm(fee.raisedWhen)

  return [
    {
      key: "waivers",
      label: WAIVERS_LABEL,
      sub: WAIVERS_SUB,
      on: fee.allowsWaivers,
      available: true,
    },
    {
      key: "codes",
      label: CODES_LABEL,
      sub: codesSub(fee.revenueOwner),
      on: fee.allowsCodes,
      available: true,
    },
    byForm
      ? {
          key: "instalments",
          label: INSTALMENTS_LABEL + NOT_AVAILABLE_SUFFIX,
          sub: PAID_IN_FULL_SUB,
          on: false,
          available: false,
        }
      : {
          key: "instalments",
          label: INSTALMENTS_LABEL,
          sub: instalmentsSub(short),
          on: fee.allowsInstalments,
          available: true,
        },
  ]
}

/* ───────────────────── the smallest first payment, :266 ─────────────────── */

/** `FeePartPayment::DRAWN_BPS`, which is the canvas's four chips. */
export const PART_MIN_BPS = [2500, 4000, 5000, 7500] as const

/** `FeePartPayment::DEFAULT_BPS` — what a row with nothing set reads as. */
export const PART_MIN_DEFAULT_BPS = 5000

export const PART_MIN_LABEL = "Smallest first payment"

/**
 * `:266`'s trailing note, verbatim — "of the fee — stored as part_min_bps".
 *
 * IT NAMES THE COLUMN ON PURPOSE. This pane is Qverse's own onboarding
 * surface, not a school's, and the operator reading it is the person a
 * support ticket will quote the column to.
 */
export const PART_MIN_NOTE = "of the fee — stored as part_min_bps"

/** "25%" for 2500 — the chip's label, which is basis points as a percentage. */
export function partMinLabel(bps: number): string {
  return `${bps / 100}%`
}

export function partMinChips(): Chip[] {
  return PART_MIN_BPS.map((bps) => ({
    value: String(bps),
    label: partMinLabel(bps),
  }))
}

/**
 * Which chip is lit.
 *
 * FALLS BACK TO THE DEFAULT, as `(f.partMin || 5000)` does — and the
 * fallback is reachable: `part_min_bps` defaults to 0 in no column, but a row
 * written before `2026_12_27_000001` normalises to 5000 on its next save, and
 * until then the served figure is whatever it held.
 *
 * A FIGURE THAT IS NOT ONE OF THE FOUR LIGHTS NOTHING, rather than lighting
 * the nearest. `FeePartPayment` clamps to 1000…10000, so 3000 is a value the
 * column can legitimately hold and no chip represents; lighting 2500 for it
 * would tell an operator the contract says something it does not.
 */
export function partMinSelected(bps: number | null): string | null {
  const value = bps ?? PART_MIN_DEFAULT_BPS
  const found = PART_MIN_BPS.find((each) => each === value)

  return found === undefined ? null : String(found)
}

/* ──────────────────────────── refunds, :267-270 ─────────────────────────── */

export const REFUNDS_LABEL = "Refunds"

/** `:512` — the three policies, with the canvas's own words for each. */
export const REFUND_CHIPS: Chip[] = [
  { value: "none", label: "Non-refundable" },
  { value: "until", label: "Full refund" },
  { value: "prorata", label: "Pro-rata" },
]

/** `:270` — the window, which only exists where the policy has one. */
export const REFUND_WITHIN = "within"

export const REFUND_DAYS_SUFFIX = "days of paying"

/** `FeeRefunds::MAX_DAYS`. */
export const REFUND_DAYS_MAX = 365

/**
 * Whether the window field is drawn — `refundDaysOn: f.refund !== "none"`.
 *
 * READ FROM THE POLICY AND NOT FROM `refundHasAWindow`, even though the API
 * serves that flag: the two agree today (`FeeRefunds::hasAWindow()` is
 * `isKnown($policy) && $policy !== NONE`), and the difference is what an
 * UNKNOWN policy does. The served flag says false for one; the canvas's rule
 * says true. A row holding an unknown policy is a row whose window an
 * operator needs to see, so the canvas's reading is the safer one — and
 * `FeeType::saving()` normalises an unknown policy away on the next write
 * anyway.
 */
export function refundDaysShown(policy: string): boolean {
  return policy !== "none"
}

/* ─────────────────── what the student is billed on, :273-274 ────────────── */

export const ON_THE_BILL_LABEL = "On the student's bill"

/**
 * `:274` — "on its own invoice — one invoice per fee".
 *
 * A STATEMENT, NOT A CONTROL, and the canvas draws it as one: a plain value
 * beside its label with nothing to press. `FeeInvoiceGrouping::ALL` has
 * exactly one member (`own`), so there is no second answer to offer — which
 * is why this is drawn as the consequence rather than as a choice.
 */
export const ON_THE_BILL_VALUE = "on its own invoice — one invoice per fee"

/** `FeeInvoiceGrouping::OWN`, the only member there is. */
export const INVOICE_GROUPING_OWN = "own"

/**
 * What the bill line says for a grouping this release knows.
 *
 * ANYTHING ELSE IS PRINTED RAW rather than described, which is the same
 * stance `feeContractScope` takes on a deleted programme: a value the client
 * cannot name is shown as the server sent it, so an operator can quote it,
 * instead of being described by a sentence that may be wrong about it.
 */
export function onTheBillValue(grouping: string): string {
  return grouping === INVOICE_GROUPING_OWN ? ON_THE_BILL_VALUE : grouping
}

export const SECTION_7_HEADING = "7 · REDUCTIONS, REFUNDS & INSTALMENTS"
