import { cn } from "@/lib/utils"

// Matches the ₦ / en-NG / NGN convention used across the codebase
const nairaFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
})

interface CurrencyDisplayProps {
  /** Accepts string (API Decimal) or number */
  amount: string | number
  className?: string
}

/**
 * The same money, as a string.
 *
 * Exported because some drawn copy puts an amount INSIDE a sentence — the
 * student Payments list draws "{paid} of {amount} paid" — and a component
 * cannot be interpolated into one. Callers that need a bare amount still use
 * CurrencyDisplay; this exists so there is one answer in this codebase to how
 * naira is written, rather than a second Intl config next to the first.
 */
export function formatNaira(amount: string | number): string {
  return nairaFormatter.format(
    typeof amount === "string" ? Number(amount) : amount
  )
}

export function CurrencyDisplay({ amount, className }: CurrencyDisplayProps) {
  return (
    <span className={cn("tabular-nums", className)}>{formatNaira(amount)}</span>
  )
}
