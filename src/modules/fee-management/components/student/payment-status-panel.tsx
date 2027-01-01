"use client"

import { useEffect, useRef } from "react"
import { motion } from "framer-motion"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { CurrencyDisplay } from "../shared/currency-display"
import { InvoiceStatusBadge } from "../shared/invoice-status-badge"
import { useVerifyPayment } from "../../hooks/use-payment"
import {
  heldPayerLine,
  paymentOutcome,
  PAYMENT_UNCONFIRMED_LINE,
  refundedPayerLine,
} from "../../payment-outcome"

interface PaymentStatusPanelProps {
  /** Gateway reference from the callback URL query param */
  reference: string | null
}

export function PaymentStatusPanel({ reference }: PaymentStatusPanelProps) {
  const verify = useVerifyPayment()
  const hasFired = useRef(false)

  // Fire verification exactly once on mount — never based on redirect params alone
  useEffect(() => {
    if (reference && !hasFired.current) {
      hasFired.current = true
      verify.mutate(reference)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Missing reference
  if (!reference) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted-foreground">
        <AlertTriangle size={36} className="opacity-40" />
        <p className="text-sm">No payment reference found in URL.</p>
        <Link href="/student/fees">
          <Button variant="outline" size="sm">
            Back to My Fees
          </Button>
        </Link>
      </div>
    )
  }

  // Verifying
  if (verify.isPending || verify.isIdle) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex flex-col items-center justify-center gap-4 py-24 text-muted-foreground"
      >
        <Loader2 size={36} className="animate-spin text-primary" />
        <p className="text-sm font-medium">Confirming your payment…</p>
        <p className="max-w-xs text-center text-xs">
          Please wait — we are verifying your payment with the gateway.
        </p>
      </motion.div>
    )
  }

  // What the check decided (paymentOutcome): only the API's answer decides
  // that a payment failed, never an error of any status.
  const outcome = paymentOutcome(verify)

  // Confirmed, received and still being processed, held for a person to
  // decide, or refunded by the gateway. D-36(1) rules bundle 66's held copy
  // applies to this panel too: a held payment is PENDING, and the pending
  // line below — "your balance will update shortly" — is not true of one,
  // which is the bare "pending" the ruling forbids.
  //
  // Bundle 67 ruling 11 (README:1481-1483) then takes one hold back out of
  // that copy. A refund Credo reports is not a decision anybody is waiting
  // on: the money has already left the gateway for the payer's card, so the
  // held sentence's "your registry has it for review and you'll hear back"
  // would be false twice over. It overturns D-34, which ruled that a Credo
  // refund showed this same held copy.
  if (
    verify.isSuccess &&
    (outcome === "confirmed" ||
      outcome === "pending" ||
      outcome === "held" ||
      outcome === "refunded")
  ) {
    const { invoice } = verify.data
    const isPaid = invoice.status === "PAID"
    const isCompleted = outcome === "confirmed"
    const isHeld = outcome === "held"
    const isRefunded = outcome === "refunded"
    /* Beside the others: an answer we could not confirm is PENDING with this
       flag next to it, never a status of its own. */
    const isUnconfirmed = verify.data?.unconfirmed === true

    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto flex max-w-md flex-col items-center gap-6 px-4 py-16 text-center"
      >
        <div
          className={
            "flex size-16 items-center justify-center rounded-full " +
            (isCompleted
              ? "bg-green-100 dark:bg-green-900/30"
              : "bg-yellow-100 dark:bg-yellow-900/30")
          }
        >
          {isCompleted ? (
            <CheckCircle2
              size={32}
              className="text-green-600 dark:text-green-400"
            />
          ) : (
            <AlertTriangle
              size={32}
              className="text-yellow-600 dark:text-yellow-400"
            />
          )}
        </div>

        <div className="space-y-2">
          {/* A hold has one drawn sentence and no drawn heading, and ruling
              11 draws the refunded state as a sentence too, so none is
              invented for either; the sentence says what happened. */}
          {!isHeld && !isRefunded && (
            <h2 className="text-lg font-semibold text-foreground">
              {isCompleted ? "Payment Confirmed" : "Payment Pending"}
            </h2>
          )}
          <p className="text-sm text-muted-foreground">
            {isRefunded
              ? refundedPayerLine(
                  verify.data.refundedMinor,
                  verify.data.refundedAt,
                  verify.data.currency
                )
              : isHeld
                ? heldPayerLine(verify.data.reference ?? reference)
                : isCompleted
                  ? "Your payment has been verified and applied to your invoice."
                  : isUnconfirmed
                    ? /* The gateway refused our key or never answered, so
                         "was received" is not something we can see. The ruled
                         sentence says what is true instead, and says it in the
                         same words the admission verify page uses. */
                      PAYMENT_UNCONFIRMED_LINE
                    : "Your payment was received but is still being processed. Your balance will update shortly."}
          </p>
        </div>

        <div className="w-full space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Amount Paid</span>
            <CurrencyDisplay
              amount={invoice.amountPaid}
              className="font-semibold text-green-600 dark:text-green-400"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Invoice Status</span>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>

        <div className="flex w-full gap-3">
          <Link href="/student/fees" className="flex-1">
            <Button variant="outline" className="w-full gap-1.5">
              <ArrowLeft size={13} />
              My Fees
            </Button>
          </Link>
          {isPaid && (
            <Link href={`/student/fees/${invoice.id}`} className="flex-1">
              <Button className="w-full">View Receipt</Button>
            </Link>
          )}
        </div>
      </motion.div>
    )
  }

  // Declined, or not checked. Only a FAILED answer is the gateway declining
  // the payment. Any error — a 404, 401, 403, 408, 422 or 429 as much as a
  // 5xx, the network or a timeout — is the check not completing, and must not
  // claim the student was not charged.
  const isDefinitelyFailed = outcome === "failed"

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto flex max-w-md flex-col items-center gap-6 px-4 py-16 text-center"
    >
      <div className="flex size-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
        <AlertTriangle size={32} className="text-destructive" />
      </div>

      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-foreground">
          {isDefinitelyFailed ? "Payment Failed" : "Verification Inconclusive"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {isDefinitelyFailed
            ? "Your payment was not completed. You have not been charged."
            : "We're still confirming your payment. If you were charged, your balance will update shortly. Contact support if this doesn't resolve in a few minutes."}
        </p>
      </div>

      <div className="flex w-full gap-3">
        <Button
          variant="outline"
          className="flex-1 gap-1.5"
          onClick={() => {
            hasFired.current = false
            verify.mutate(reference)
          }}
        >
          <RefreshCw size={13} />
          Retry
        </Button>
        <Link href="/student/fees" className="flex-1">
          <Button variant="ghost" className="w-full gap-1.5">
            <ArrowLeft size={13} />
            My Fees
          </Button>
        </Link>
      </div>
    </motion.div>
  )
}
