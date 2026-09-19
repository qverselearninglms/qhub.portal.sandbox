"use client"

import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { callbackReference } from "@/lib/payment-callback"
import { PaymentVerificationView } from "../../components"
import { useVerifyAdmissionPayment } from "../../hooks/useAdmissionQueries"

// ─── Verification ───────────────────────────────────────────────────────────
// The gateway returns the payer here with its own reference (transRef) and no
// documented amount, so nothing is read from the address but the reference.
// Every admission fee verifies through the same call, and the view shows what
// that call answers.

function VerifyPayment({ reference }: { reference: string }) {
  const { data, isLoading, error } = useVerifyAdmissionPayment(reference)
  return (
    <PaymentVerificationView
      title="Payment Verification"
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
        title="Payment Verification"
        isLoading={false}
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
