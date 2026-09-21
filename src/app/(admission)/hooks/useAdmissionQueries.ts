/* ------------------------------------------------------------------ */
/*  Admission Module — React Query Hooks                               */
/* ------------------------------------------------------------------ */

"use client"

import { useEffect, useRef } from "react"
import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import {
  admissionKeys,
  admissionMutationOptions,
  admissionQueryOptions,
  admissionService,
  verifyRefetchInterval,
} from "../services/admissionService"
import { useAdmissionStore } from "../store/admissionStore"
import type { AdmissionStudent } from "../types/admission"

async function syncAdmissionStudent(
  queryClient: QueryClient,
  setStudent: (student: AdmissionStudent) => void,
  nextStudent?: AdmissionStudent
) {
  const student =
    nextStudent ?? (await admissionService.fetchStudentAdmission())
  setStudent(student)
  queryClient.setQueryData(admissionKeys.student(), student)
  return student
}

/* ------------------------------------------------------------------ */
/*  Fetch Fees                                                          */
/* ------------------------------------------------------------------ */

export function useFees() {
  const setFees = useAdmissionStore((s) => s.setFees)

  return useQuery({
    ...admissionQueryOptions.fees(),
    staleTime: 1000 * 60 * 10,
    queryFn: async () => {
      const data = await admissionService.fetchFees()
      setFees(data)
      return data
    },
  })
}

/* ------------------------------------------------------------------ */
/*  Fetch Student Admission Data                                        */
/* ------------------------------------------------------------------ */

export function useStudentAdmission() {
  const setStudent = useAdmissionStore((s) => s.setStudent)

  return useQuery({
    ...admissionQueryOptions.student(),
    staleTime: 1000 * 60,
    queryFn: async () => {
      const data = await admissionService.fetchStudentAdmission()
      setStudent(data)
      return data
    },
  })
}

/* ------------------------------------------------------------------ */
/*  Initiate Application Payment                                        */
/* ------------------------------------------------------------------ */

export function useInitiateApplicationPayment() {
  return useMutation({
    ...admissionMutationOptions.initiateApplicationPayment(),
  })
}

/* ------------------------------------------------------------------ */
/*  Verify an Admission Payment (any fee type)                        */
/*                                                                    */
/*  One verify call whatever the fee: the gateway's callback          */
/*  carries only a reference, and the API answers for that payment.   */
/*                                                                    */
/*  The pending band tells the payer "this page updates itself"       */
/*  (bundle 66 ruling 1), so the query polls while the payment is     */
/*  still being confirmed and stops the moment it is not — paid,      */
/*  failed, held, or the call itself failing. Never in a hidden tab:  */
/*  each ask costs the API a Credo call, and a payer who has walked   */
/*  away is not reading the band.                                     */
/* ------------------------------------------------------------------ */

export function useVerifyAdmissionPayment(reference: string) {
  const setStudent = useAdmissionStore((s) => s.setStudent)
  const queryClient = useQueryClient()
  // When this page started waiting on this reference, so the cadence can back
  // off rather than ask every ten seconds for as long as the tab is open.
  // Read in an effect, never during render: the clock is not pure.
  const startedAt = useRef<number | null>(null)
  useEffect(() => {
    startedAt.current = Date.now()
  }, [reference])

  return useQuery({
    ...admissionQueryOptions.verifyPayment(reference),
    queryFn: async () => {
      const result = await admissionService.verifyPayment(reference)
      await syncAdmissionStudent(queryClient, setStudent)
      return result
    },
    enabled: !!reference,
    retry: 2,
    refetchInterval: (query) =>
      verifyRefetchInterval(
        query.state,
        Date.now() - (startedAt.current ?? Date.now())
      ),
    refetchIntervalInBackground: false,
  })
}

/* ------------------------------------------------------------------ */
/*  Initiate Acceptance Fee Payment                                      */
/* ------------------------------------------------------------------ */

export function useInitiateAcceptanceFeePayment() {
  return useMutation({
    ...admissionMutationOptions.initiateAcceptanceFeePayment(),
  })
}

/* ------------------------------------------------------------------ */
/*  Initiate Tuition Payment                                             */
/* ------------------------------------------------------------------ */

export function useInitiateTuitionPayment() {
  return useMutation({
    ...admissionMutationOptions.initiateTuitionPayment(),
  })
}

/* ------------------------------------------------------------------ */
/*  Dev-only mutations                                                   */
/* ------------------------------------------------------------------ */

export function useDevSimulate() {
  const setStudent = useAdmissionStore((s) => s.setStudent)
  const queryClient = useQueryClient()

  const simulateAppPaymentPaid = useMutation({
    ...admissionMutationOptions.simulateAppPaymentPaid(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const simulateApplied = useMutation({
    ...admissionMutationOptions.simulateApplied(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const simulateOffered = useMutation({
    ...admissionMutationOptions.simulateOffered(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const simulateAccepted = useMutation({
    ...admissionMutationOptions.simulateAccepted(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const simulateDeclined = useMutation({
    ...admissionMutationOptions.simulateDeclined(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const simulateExpired = useMutation({
    ...admissionMutationOptions.simulateExpired(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const simulateTuitionPaid = useMutation({
    ...admissionMutationOptions.simulateTuitionPaid(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  const resetAll = useMutation({
    ...admissionMutationOptions.resetAll(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })

  return {
    simulateAppPaymentPaid,
    simulateApplied,
    simulateOffered,
    simulateAccepted,
    simulateDeclined,
    simulateExpired,
    simulateTuitionPaid,
    resetAll,
  }
}

/* ------------------------------------------------------------------ */
/*  Accept Admission                                                     */
/* ------------------------------------------------------------------ */

export function useAcceptAdmission() {
  const setStudent = useAdmissionStore((s) => s.setStudent)
  const queryClient = useQueryClient()

  return useMutation({
    ...admissionMutationOptions.acceptAdmission(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })
}

/* ------------------------------------------------------------------ */
/*  Decline Admission                                                    */
/* ------------------------------------------------------------------ */

export function useDeclineAdmission() {
  const setStudent = useAdmissionStore((s) => s.setStudent)
  const queryClient = useQueryClient()

  return useMutation({
    ...admissionMutationOptions.declineAdmission(),
    onSuccess: async (data) => {
      await syncAdmissionStudent(queryClient, setStudent, data)
    },
  })
}
