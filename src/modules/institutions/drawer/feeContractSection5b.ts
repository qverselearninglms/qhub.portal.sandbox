import type { Chip } from "./feeContractChips"

/**
 * §5b · EXTRA-YEAR STUDENTS — `Fee Contract Setup.dc.html:251-258`, `:493-495`.
 *
 * B174 drew this as "7 · Extra-year students". B175 §2 renumbered it: "The
 * extra-year card is '5b · Extra-year students'. It stays where it's drawn,
 * right after 5 (price), because it's a price setting. 7 · Reductions, refunds
 * & instalments keeps its number."
 *
 * THE DERIVATIONS LIVE HERE AND NOT IN THE MARKUP, which is this module's own
 * convention (`feeContractSection7`, `feeContractChips`, `feeContractChecks`):
 * every rule the section applies can then be named in a test, and the editor
 * stays a lift.
 *
 * ===================================================================
 * `unit` IS STORED AND NOT YET CHARGED, AND THE NOTE SAYS SO
 * ===================================================================
 * B175 §3: "No approval step in this slice. The option is stored, frozen with
 * the contract version, and shown." Per-unit pricing needs an adviser's
 * approval of the extra-year student's course list to exist at all.
 *
 * The API serves `extraYearPerUnitHonoured` beside the term so a surface can
 * tell a recorded term from an enforced one without knowing which slices have
 * shipped. The NOTE is composed here rather than read off the wire, because
 * the canvas composes it (`xyNote`, a view-model derivation over `f.xy` and
 * `f.name`) and because the console reads the FROZEN shape, which deliberately
 * does not carry copy — freezing a sentence would pin a wording the next
 * bundle may correct, as B175 §3 has already corrected this one.
 *
 * The API has its own copy of these four sentences for the TENANT host's
 * read-only fee schedule (`FeeExtraYearPricing::note()`). Two surfaces, one
 * ruling; neither reads the other.
 */

/** `:253` — the card's heading, verbatim, with B175 §2's number. */
export const SECTION_5B_HEADING = "5b · EXTRA-YEAR STUDENTS"

/** `:254` — the line under it. */
export const SECTION_5B_SUB =
  "Students past their programme's final year who still owe courses."

/**
 * `:493` — the four chips, in the drawn order with the drawn labels.
 *
 * The values are what the column stores, and the API refuses anything else:
 * `FeeExtraYearPricing::normalise()` throws rather than coercing, because
 * these terms freeze into an immutable published version where a guess
 * becomes permanent.
 */
export const EXTRA_YEAR_CHIPS: Chip[] = [
  { value: "full", label: "Full fee" },
  { value: "unit", label: "Per credit unit" },
  { value: "flat", label: "Reduced flat fee" },
  { value: "none", label: "Not charged" },
]

/** The option a fee has when nothing was said — the canvas's `(f.xy || "full")`. */
export const EXTRA_YEAR_DEFAULT = "full"

/**
 * The canvas's own labels for the amount input (`xyValL`), kept verbatim for
 * the record even though the editor draws the words without the glyph.
 *
 * The `Money` primitive this editor already uses for §5 renders the ₦ itself,
 * immediately before the input — so passing these strings through would print
 * it twice. `extraYearAmountLabel()` below is what the editor passes.
 */
export const DRAWN_AMOUNT_LABELS: Record<string, string> = {
  unit: "₦ per credit unit",
  flat: "₦ flat",
}

/** `:494` — whether the amount input is drawn at all. */
export function extraYearAmountShown(pricing: string | null): boolean {
  return normalise(pricing) === "unit" || normalise(pricing) === "flat"
}

/**
 * The amount input's label, WITHOUT the naira glyph.
 *
 * The glyph belongs to the `Money` primitive, which puts it between the label
 * and the input. `DRAWN_AMOUNT_LABELS` above holds the canvas's literal
 * strings so the two can be held against each other.
 */
export function extraYearAmountLabel(pricing: string | null): string {
  return normalise(pricing) === "unit" ? "per credit unit" : "flat"
}

/**
 * `:495` — the note under the chips, as B175 §3 corrected it.
 *
 * THE FEE'S NAME, LOWERCASED, is interpolated into two of them, so the
 * sentence reads "pays tuition in full" rather than naming a field.
 *
 * The `unit` sentence is §3's REPLACEMENT. B174's canvas said "Charged on the
 * courses they register: units × the rate. Raised once registration is
 * approved" — a promise about behaviour that does not exist. A bursar reading
 * it would believe the charge works.
 */
export function extraYearNote(pricing: string | null, feeName: string): string {
  const fee = feeName.trim().toLowerCase()

  switch (normalise(pricing)) {
    case "unit":
      return "Per-unit pricing is charged once course approval exists. Until then extra-year students pay the full fee."
    case "flat":
      return "One flat amount for the session, whatever they register."
    case "none":
      return `Extra-year students aren't charged ${fee}.`
    default:
      return `An extra-year student pays ${fee} in full, like everyone else.`
  }
}

/**
 * An unrecognised stored value reads as the default rather than drawing
 * nothing.
 *
 * The API refuses an unknown option on the way IN, so this cannot arrive from
 * a write this console made — but a row stored before the API guarded the
 * column can hold anything, and a card that drew no chip selected and no note
 * would read as a rendering fault rather than as a fact. `FeeExtraYearPricing`
 * falls back the same way, for the same reason and in the same direction: the
 * option that charges what every other student pays.
 */
function normalise(pricing: string | null): string {
  const value = (pricing ?? "").trim().toLowerCase()

  return EXTRA_YEAR_CHIPS.some((chip) => chip.value === value)
    ? value
    : EXTRA_YEAR_DEFAULT
}
