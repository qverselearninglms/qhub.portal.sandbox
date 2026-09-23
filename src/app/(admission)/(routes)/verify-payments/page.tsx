"use client"

import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { callbackReference } from "@/lib/payment-callback"
import { PaymentVerificationView } from "../../components"
import { useVerifyAdmissionPayment } from "../../hooks/useAdmissionQueries"
import {
  VERIFY_NO_REFERENCE_TITLE,
  verifyTitle,
} from "../../services/admissionService"

// ─── Verification ───────────────────────────────────────────────────────────
// The gateway returns the payer here with its own reference (transRef) and no
// documented amount, so nothing is read from the address but the reference.
// Every admission fee verifies through the same call, and the view shows what
// that call answers.
//
// The page names the fee it is verifying, never the generic title (bundle 66
// ruling 2): "Verifying: {fee name} — {session}", or "Verifying: {fee name}"
// where no session resolves, which is the ordinary case for an admission fee
// (D-36(2)), the fee name in sentence case (bundle 67 ruling 10).
//
// Where the address carries no reference there is no payment to look up, and
// bundle 67 ruling 10 gives that state a title of its own — "We can't find
// that payment" — in place of the generic one D-36(2) had left there.

function VerifyPayment({ reference }: { reference: string }) {
  const { data, isLoading, error } = useVerifyAdmissionPayment(reference)
  return (
    <PaymentVerificationView
      title={verifyTitle(data)}
      isLoading={isLoading}
      error={error}
      data={data}
      redirectTo="/process-admission"
    />
  )
}

// ─── Unified Content ────────────────────────────────────────────────────────

function VerifyPaymentContent() {
  const reference = callbackReference(useSearchParams())

  if (!reference) {
    return (
      <PaymentVerificationView
        title={VERIFY_NO_REFERENCE_TITLE}
        isLoading={false}
        // Ruling 10 gives this state's title verbatim but only describes its
        // body ("names what to bring to the registry"), and no such string
        // exists in the bundle or on any canvas. The shipped sentence stays
        // until one is drawn; inventing the registry's instructions here
        // would be inventing copy.
        error={
          new Error("No payment reference found. Please retry your payment.")
        }
        data={undefined}
        redirectTo="/process-admission"
      />
    )
  }

  return <VerifyPayment reference={reference} />
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function VerifyPaymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70vh] items-center justify-center">
          <div className="space-y-4 text-center">
            <Skeleton className="mx-auto h-12 w-12 rounded-full" />
            <Skeleton className="mx-auto h-4 w-48" />
          </div>
        </div>
      }
    >
      <VerifyPaymentContent />
    </Suspense>
  )
}
