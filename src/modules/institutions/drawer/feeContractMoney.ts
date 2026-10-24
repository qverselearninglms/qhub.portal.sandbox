import type { WireContractFee } from "@/modules/institutions/services/feeContract"

/**
 * THE CONTRACT'S MONEY, FORMATTED.
 *
 * Kobo in, drawn naira out. The API is minor units throughout and commission
 * is basis points; the canvas is neither — it seeds `commission: 10` for ten
 * percent and writes rule amounts in naira — so every conversion happens here
 * and nowhere else.
 */

/**
 * Kobo to the drawn naira figure.
 *
 * WHOLE NAIRA WHEN THE KOBO PART IS ZERO, and two places when it is not. The
 * canvas rounds to whole naira unconditionally (`Math.round`, :379), which is
 * right for its own seeded figures and wrong for a real column: a fee at
 * ₦25,000.50 would draw as ₦25,000 and an operator would read back a price
 * fifty kobo from the one that will be charged. Rounding a figure on the way
 * to a screen is also how a saved value loses the fraction, if the screen's
 * value is ever sent back.
 */
export function naira(minor: number): string {
  const safe = Number.isFinite(minor) ? minor : 0
  const whole = Math.trunc(safe / 100)
  const kobo = Math.abs(safe % 100)
  /*
   * Grouped with the canvas's own expression (:379) rather than
   * `toLocaleString`. The guard that forbids a locale across every console
   * file cannot tell a number's call from a Date's — but the rule behind it
   * applies here on its own terms: a figure that groups differently for an
   * operator in Berlin is a contract amount that reads differently depending
   * on who opened the drawer.
   */
  const body = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",")

  return kobo === 0 ? `₦${body}` : `₦${body}.${String(kobo).padStart(2, "0")}`
}

/**
 * Every rate a fee can charge, in kobo.
 *
 * THE FLAT AMOUNT IS ALWAYS IN THE LIST, even for a rules-priced fee —
 * `amounts(x)` is `mode === "rules" ? rules.concat([flat]) : [flat]`
 * (`Fee Contract Setup.dc.html:408`), and the server's `everyRateMinor()`
 * records the same thing: the flat amount is what a student matching no rule
 * pays, so a range that left it out would advertise a floor nobody is charged.
 */
export function everyRateMinor(
  fee: Pick<WireContractFee, "pricingMode" | "amountMinor" | "rules">
): number[] {
  const flat = fee.amountMinor ?? 0

  return fee.pricingMode === "rules"
    ? [...fee.rules.map((r) => r.amountMinor), flat]
    : [flat]
}

/**
 * The fee-list row's amount — one figure, or a range.
 *
 * "₦25,000" when every rate is the same, "₦15,000–₦25,000" when they are not
 * (`amtText`, :409). A rules-priced fee whose rules all match its flat amount
 * therefore draws as a single figure, which is correct: the student pays that
 * whatever bracket they fall in.
 */
export function amountRangeText(
  fee: Pick<WireContractFee, "pricingMode" | "amountMinor" | "rules">
): string {
  const rates = everyRateMinor(fee)
  const lo = Math.min(...rates)
  const hi = Math.max(...rates)

  return lo === hi ? naira(lo) : `${naira(lo)}–${naira(hi)}`
}
