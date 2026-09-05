import apiClient from "@/lib/clients/apiClient"

/**
 * What Qverse has invoiced this institution.
 *
 * Amounts are minor units throughout — kobo for NGN — because formatting is
 * the client's job and a float on the wire is a rounding error waiting to be
 * argued about with a customer.
 */

export type WireInstitutionInvoice = {
  number: string
  description: string | null
  currency: string
  totalMinor: number
  paidMinor: number
  /**
   * Only these two are sent. A DRAFT has not been issued so nobody owes it,
   * and a VOID has been cancelled — the canvas draws only UNPAID and PAID, so
   * a voided row would take the unpaid treatment and claim a debt that was
   * withdrawn.
   */
  /** VOID is a cancelled invoice: shown, but owed by nobody. */
  status: "ISSUED" | "PAID" | "VOID"
  /** Derived, not stored — an issued invoice past its due date. */
  isOverdue: boolean
  issuedOn: string | null
  dueOn: string | null
  paidAt: string | null
}

export type WireInstitutionBilling = {
  invoices: WireInstitutionInvoice[]
  summary: {
    outstandingMinor: number
    outstandingCount: number
    overdueMinor: number
    overdueCount: number
    paidMinor: number
    paidCount: number
    currency: string | null
  }
  /** Null when neither the subscription nor its plan sets a rate. */
  rate: { perStudentMinor: number; currency: string } | null
}

const AUTH = { access_token: true } as const

export const institutionBillingApi = {
  show: () =>
    apiClient
      .get<{ data: WireInstitutionBilling }>("/institution/billing", AUTH)
      .then((r) => r.data),
}

export const institutionBillingQueryOptions = {
  ledger: () => ({
    queryKey: ["institution", "billing"] as const,
    queryFn: () => institutionBillingApi.show(),
  }),
}
