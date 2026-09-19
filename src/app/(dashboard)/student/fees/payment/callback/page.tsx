"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { callbackReference } from "@/lib/payment-callback"
import { PaymentStatusPanel } from "@/modules/fee-management/components/student/payment-status-panel"

// Credo returns the payer here with its own reference as ?transRef=; a link
// the portal builds carries ?reference=. Either one verifies.
function CallbackContent() {
  const reference = callbackReference(useSearchParams())
  return <PaymentStatusPanel reference={reference} />
}

export default function PaymentCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24">
          <Loader2 size={28} className="animate-spin text-primary" />
        </div>
      }
    >
      <CallbackContent />
    </Suspense>
  )
}
