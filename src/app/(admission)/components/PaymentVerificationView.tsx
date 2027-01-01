"use client"

import { useEffect, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import { Button } from "@/components/ui/button"
import { errorMessage } from "@/lib/api-error"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { StatusBadgeWidget } from "./StatusBadgeWidget"
import {
  AlertTriangle,
  CheckCircle,
  Loader2,
  XCircle,
  ArrowRight,
} from "lucide-react"
import {
  PAYMENT_PENDING_LINE,
  PAYMENT_UNCONFIRMED_LINE,
  heldPayerLine,
  isGatewayRefund,
  refundedPayerLine,
} from "@/modules/fee-management/payment-outcome"
import { VERIFY_API_PENDING } from "../services/admissionService"
import type { PaymentVerificationResponse } from "../types/admission"

interface PaymentVerificationViewProps {
  /** Page title shown at the top */
  title: string
  /** Whether the verification query is still loading */
  isLoading: boolean
  /** Error from the query */
  error: Error | null
  /** The verification result */
  data?: PaymentVerificationResponse
  /** Where to redirect after success */
  redirectTo: string
  /** Auto-redirect countdown in seconds */
  countdownSeconds?: number
}

export function PaymentVerificationView({
  title,
  isLoading,
  error,
  data,
  redirectTo,
  countdownSeconds = 10,
}: PaymentVerificationViewProps) {
  const router = useRouter()
  const [countdown, setCountdown] = useState(countdownSeconds)

  /* The one hold whose payer is not waiting on a decision: bundle 67 ruling
     11 (README:1481-1483) gives the payer of a refund Credo reports a state
     of its own — "Refunded — ₦{n} went back to your card on {date}. The fee
     is open again." — overturning D-34, which showed them the held copy.
     Read off the reason, never off the figure: a refund Credo has only
     queued is a real gateway_refund hold that carries no figure at all.

     Heldness is tested first so this page's gate is the SAME gate
     paymentOutcome() applies for the student panel — it returns "refunded"
     only inside `verify.data?.held === true` — and the two surfaces cannot
     answer differently. A reason on a non-held answer would otherwise print
     ruling 11's sentence off a payment nothing is holding. */
  const refunded = data?.held === true && isGatewayRefund(data.heldReason)

  const handleRedirect = useCallback(() => {
    router.push(redirectTo)
  }, [router, redirectTo])

  /* Auto-redirect countdown */
  useEffect(() => {
    if (!data?.success) return

    if (countdown <= 0) {
      handleRedirect()
      return
    }

    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1)
    }, 1000)

    return () => clearInterval(timer)
  }, [data?.success, countdown, handleRedirect])

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-full max-w-md"
      >
        <Card className="relative overflow-hidden border-border/50 shadow-xl">
          {/* Top gradient */}
          <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-primary/60 via-primary to-primary/60" />

          <CardHeader className="text-center">
            <CardTitle className="text-xl font-bold">{title}</CardTitle>
          </CardHeader>

          <CardContent className="space-y-6">
            <AnimatePresence mode="wait">
              {/* LOADING STATE */}
              {isLoading && (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-4 py-8"
                >
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  >
                    <Loader2 className="size-12 text-primary" />
                  </motion.div>
                  <p className="text-sm text-muted-foreground">
                    Verifying your payment with the gateway…
                  </p>
                  <div className="w-full space-y-2">
                    <Skeleton className="mx-auto h-4 w-3/4" />
                    <Skeleton className="mx-auto h-4 w-1/2" />
                  </div>
                </motion.div>
              )}

              {/* ERROR STATE — only where there is no answer to show.
                  Once the page is polling, a single failed poll leaves
                  react-query in `status: "error"` with the pending answer
                  still in `data`; showing "Verification failed" over it
                  would tell a payer whose money is in flight that it failed,
                  and hand them a retry button, which is the paying-twice the
                  band exists to prevent. */}
              {!isLoading && error && data === undefined && (
                <motion.div
                  key="error"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-4 py-8"
                >
                  <div className="rounded-full bg-destructive/10 p-4">
                    <XCircle className="size-10 text-destructive" />
                  </div>
                  <p className="text-center text-sm font-medium text-destructive">
                    {errorMessage(
                      error,
                      "Verification failed. Please try again."
                    )}
                  </p>
                  <Button variant="outline" onClick={handleRedirect}>
                    Go Back & Retry
                  </Button>
                </motion.div>
              )}

              {/* SUCCESS STATE */}
              {!isLoading && data?.success && (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-5 py-6"
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 200,
                      damping: 12,
                      delay: 0.2,
                    }}
                    className="rounded-full bg-emerald-500/10 p-5 dark:bg-emerald-500/20"
                  >
                    <CheckCircle className="size-12 text-emerald-500" />
                  </motion.div>

                  <div className="space-y-2 text-center">
                    <p className="text-lg font-semibold text-foreground">
                      Payment Verified!
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Reference:{" "}
                      <span className="font-mono">{data.reference}</span>
                    </p>
                    <StatusBadgeWidget
                      label={`₦${data.amount.toLocaleString()} — Confirmed`}
                      status="success"
                    />
                  </div>

                  {/* Countdown */}
                  <div className="flex flex-col items-center gap-3">
                    <p className="text-xs text-muted-foreground">
                      Redirecting in{" "}
                      <span className="font-bold text-primary tabular-nums">
                        {countdown}s
                      </span>
                    </p>

                    {/* Progress ring */}
                    <svg className="size-10" viewBox="0 0 40 40">
                      <circle
                        cx="20"
                        cy="20"
                        r="16"
                        fill="none"
                        strokeWidth="3"
                        className="stroke-muted"
                      />
                      <motion.circle
                        cx="20"
                        cy="20"
                        r="16"
                        fill="none"
                        strokeWidth="3"
                        className="stroke-primary"
                        strokeLinecap="round"
                        strokeDasharray={100}
                        initial={{ strokeDashoffset: 0 }}
                        animate={{
                          strokeDashoffset:
                            100 - (countdown / countdownSeconds) * 100,
                        }}
                        transition={{ duration: 1, ease: "linear" }}
                        transform="rotate(-90 20 20)"
                      />
                    </svg>

                    <Button
                      onClick={handleRedirect}
                      className="btn-glow gap-2"
                      size="lg"
                    >
                      Continue Now
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </motion.div>
              )}

              {/* ANSWERED, NOT A SUCCESS — being confirmed, held, or declined.
                  An answer outlives a later failed poll, so this does not
                  stand down for `error`: what was answered is still what is
                  true of the payment. */}
              {!isLoading && data !== undefined && !data.success && (
                <motion.div
                  key="unsettled"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-4 py-6"
                >
                  {data.status === "failed" ? (
                    /* The gateway declined it: the page's own error treatment,
                       and its shipped line, so a decline is never a bare title
                       either. */
                    <>
                      <div className="rounded-full bg-destructive/10 p-4">
                        <XCircle className="size-10 text-destructive" />
                      </div>
                      <p className="text-center text-sm font-medium text-destructive">
                        {data.message}
                      </p>
                      <Button variant="outline" onClick={handleRedirect}>
                        Go Back &amp; Retry
                      </Button>
                    </>
                  ) : (
                    /* Still being confirmed, or held for a person to decide.
                       One band either way, in this app's shipped pending
                       treatment (D-36(3)); what tells them apart is the
                       sentence, which is what bundle 66 rules distinct.

                       The band carries a promise — that nothing more is owed
                       and the page updates itself — so it is shown only for
                       an answer that promise is true of: a hold, or a
                       payment the API still calls PENDING. Any other answer
                       (a refund asked for, or a status this portal does not
                       know) keeps the title and the reference row and
                       promises nothing. */
                    <>
                      {(data.held ||
                        data.unconfirmed ||
                        data.apiStatus === VERIFY_API_PENDING) && (
                        <div className="w-full rounded-xl bg-yellow-100 px-4 py-3 dark:bg-yellow-900/30">
                          <div className="flex items-start gap-3">
                            <AlertTriangle
                              size={20}
                              className="mt-0.5 shrink-0 text-yellow-600 dark:text-yellow-400"
                            />
                            {/* Bundle 67 ruling 10 maps the band to --warn-bg,
                                its icon to --warn and its BODY to --txt: the
                                sentence reads in the ordinary foreground
                                colour, not in the warn tone the icon carries. */}
                            <p className="text-sm text-foreground">
                              {refunded
                                ? refundedPayerLine(
                                    data.refundedMinor,
                                    data.refundedAt,
                                    data.currency
                                  )
                                : data.held
                                  ? heldPayerLine(data.ourReference)
                                  : data.unconfirmed
                                    ? /* We could not reach the gateway or it
                                         refused the school's key, so the
                                         pending promise is not ours to make:
                                         its sentence opens "Payment received",
                                         and we cannot see that it was. */
                                      PAYMENT_UNCONFIRMED_LINE
                                    : PAYMENT_PENDING_LINE}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* The gateway's own reference, beneath the band. A held
                          payment's sentence already names the reference the
                          registry quotes, so it is not printed twice — and
                          ruling 11's refunded sentence names none, so for
                          that one the row is printed after all, on the same
                          reason this condition was written for. */}
                      {(!data.held || refunded) && (
                        <p className="text-sm text-muted-foreground">
                          Reference:{" "}
                          <span className="font-mono break-all">
                            {data.gatewayReference ?? data.reference}
                          </span>
                        </p>
                      )}
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
