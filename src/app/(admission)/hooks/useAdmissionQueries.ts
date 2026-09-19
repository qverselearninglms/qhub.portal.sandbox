/* ------------------------------------------------------------------ */
/*  Admission Module — React Query Hooks                               */
/* ------------------------------------------------------------------ */

"use client"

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
/* ------------------------------------------------------------------ */

export function useVerifyAdmissionPayment(reference: string) {
  const setStudent = useAdmissionStore((s) => s.setStudent)
  const queryClient = useQueryClient()

  return useQuery({
    ...admissionQueryOptions.verifyPayment(reference),
    queryFn: async () => {
      const result = await admissionService.verifyPayment(reference)
      await syncAdmissionStudent(queryClient, setStudent)
      return result
    },
    enabled: !!reference,
    retry: 2,
    staleTime: Infinity,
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
