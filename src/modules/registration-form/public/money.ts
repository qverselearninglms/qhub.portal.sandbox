/**
 * MONEY AS THE STUDENT'S FORM DRAWS IT — canvas `regform.js:254`.
 *
 * ===================================================================
 * MAJOR UNITS, AND THIS IS THE WHOLE REASON THE FILE EXISTS
 * ===================================================================
 * The public reads serve fee amounts in NAIRA, as a decimal string:
 * `'amount' => number_format((float) $invoice->amount, 2, '.', '')`, with the
 * controller's own note — "Major units, as `amount` is stored and as every
 * other fee figure on a student-facing read is served."
 *
 * THE ESTATE'S OTHER TWO FORMATTERS TAKE KOBO. `SettlementsTab`'s `naira()`
 * and `accommodation.ts`'s `nairaFromMinor()` both divide by 100. Passing
 * this payload to either shows a student ₦75 where they owe ₦7,500 — and
 * nothing fails, because both arguments are numbers and both answers look
 * like money. That is why this is a named function in the module that owns
 * the payload rather than an import from a neighbour.
 *
 * The 100x boundary has its own history here: `koboFromNaira`'s docblock
 * calls the failure silent and that is exactly the shape of it.
 */

/** The character, named once so no file has to carry the escape. */
export const NAIRA = "₦"

/**
 * A figure in naira, drawn as the canvas draws it.
 *
 * WHOLE NAIRA, ROUNDED. `String(Math.round(v || 0))` — the drawn form shows
 * no kobo anywhere, and this rounds rather than truncating, which is the
 * drawn behaviour and the one that does not quietly favour the school.
 *
 * COMMAS EVERY THREE DIGITS, by the canvas's own lookahead.
 */
export function naira(major: number): string {
  if (!Number.isFinite(major)) {
    /*
     * NaN IS NOT ₦0. An unparseable amount means the figure is unknown, and
     * drawing a confident zero would tell a student they owe nothing. The
     * caller decides what to draw instead — see `nairaFromWire`.
     */
    return ""
  }

  const whole = Math.round(major)
  const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")

  /*
   * THE SIGN GOES OUTSIDE THE SYMBOL. The canvas never passes a negative —
   * its adjustment lines do `(a.amount < 0 ? "−" : "+") + naira(abs)` — so
   * this is the shape for a caller that does not, and it puts the minus
   * before the ₦ rather than between it and the digits.
   */
  return whole < 0 ? `-${NAIRA}${digits}` : `${NAIRA}${digits}`
}

/**
 * A figure as the wire sends it: a decimal string in naira, or null.
 *
 * NULL IS NOT ZERO. `feeLine()` serves `null` for an invoice with no amount,
 * and an unpriced fee is not a free one — the empty string lets the caller
 * draw whatever it draws for "we do not know yet" rather than "₦0".
 */
export function nairaFromWire(amount: string | null | undefined): string {
  if (amount === null || amount === undefined || amount.trim() === "") {
    return ""
  }

  return naira(Number(amount))
}

/**
 * Several amounts added up, then drawn — the canvas's "Total ₦12,000".
 *
 * SUMMED IN MAJOR UNITS BEFORE ROUNDING, so a total is the rounding of the
 * sum and not the sum of the roundings. Two fees of ₦7,500.50 total ₦15,001,
 * not ₦15,002.
 *
 * AN UNPRICED LINE MAKES THE TOTAL UNKNOWN rather than being counted as
 * zero, for the reason `nairaFromWire` returns the empty string.
 */
export function nairaTotal(amounts: Array<string | null | undefined>): string {
  let sum = 0

  for (const amount of amounts) {
    if (amount === null || amount === undefined || amount.trim() === "") {
      return ""
    }

    const value = Number(amount)

    if (!Number.isFinite(value)) {
      return ""
    }

    sum += value
  }

  return naira(sum)
}
