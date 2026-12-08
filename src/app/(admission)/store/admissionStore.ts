/* ------------------------------------------------------------------ */
/*  Admission Module — Zustand Store                                   */
/* ------------------------------------------------------------------ */

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type {
  AdmissionStudent,
  FeeSchedule,
  AdmissionStep,
} from "../types/admission"
import {
  getEnabledStepKeys,
  DEFAULT_ADMISSION_STEPS,
} from "@/lib/admissionConfig"

interface AdmissionState {
  student: AdmissionStudent | null
  fees: FeeSchedule | null
  currentStep: AdmissionStep
  enabledStepKeys: Set<string>

  /* Actions */
  setStudent: (student: AdmissionStudent) => void
  setFees: (fees: FeeSchedule) => void
  computeStep: () => void
  reset: () => void
}

/**
 * Derives the current step from the student's data and the hard-wired set of
 * enabled process steps (src/lib/admissionConfig.ts). This is the single
 * source of truth for which section to display.
 *
 * A payment stage is treated as ALREADY SATISFIED for either of two reasons,
 * and they are different facts:
 *
 *  - THE STAGE IS DISABLED here, in this build's step config.
 *  - THE SCHOOL DOES NOT CHARGE THE FEE, which only the API knows. An
 *    application fee and an acceptance fee are not compulsory, and a school
 *    that charges neither has no fee row, therefore no invoice, therefore a
 *    `*_payment_status` of 'unpaid' that is indistinguishable from a debt.
 *    `*_fee_charged` is what tells them apart.
 *
 * The step CHIP is not removed in either case: the stage is satisfied, so the
 * stepper walks past it and it draws in its existing done state. Dropping a
 * chip would change the shape of the indicator for one school and need a
 * design treatment; marking it done invents no new visual.
 *
 * enabledStepKeys has exactly one writer — the initializer below. Nothing may
 * overwrite it at runtime: a narrower set would skip a payment gate and call
 * an unpaid applicant COMPLETED.
 */
function deriveStep(
  student: AdmissionStudent | null,
  enabledKeys: Set<string>
): AdmissionStep {
  if (!student) return 0 // APPLICATION_PAYMENT

  const isOn = (key: string) => enabledKeys.has(key)

  /**
   * Whether the school charges this fee at all.
   *
   * `undefined` is "yes", deliberately. The key is optional on
   * `AdmissionStudent` so a build talking to an API that has not shipped it
   * keeps its payment gates: reading a missing key as "not charged" would
   * skip a real gate and call an unpaid applicant COMPLETED, which is the
   * exact failure the note on `enabledStepKeys` above exists to prevent.
   * Only an explicit `false` — the school charges nothing under this name —
   * opens the gate.
   */
  const charges = (flag: boolean | undefined) => flag !== false

  // Step 0 → Application payment not done (skippable if disabled)
  if (
    isOn("APPLICATION_PAYMENT") &&
    charges(student.application_fee_charged) &&
    student.application_payment_status !== "paid"
  )
    return 0

  // Step 1 → Paid but has not applied yet (always required)
  if (!student.has_applied) return 1

  // Step 2 → Applied but admission not yet offered/accepted (always required)
  if (
    student.admission_status === "pending" ||
    student.admission_status === "rejected" ||
    student.admission_status === "declined" ||
    student.admission_status === "expired"
  )
    return 2

  // Step 3 → Admission offered or accepted, needs acceptance fee payment (skippable if disabled)
  if (
    isOn("ACCEPTANCE_FEE") &&
    charges(student.acceptance_fee_charged) &&
    student.acceptance_payment_status !== "paid"
  )
    return 3

  // Step 4 → Tuition not paid (skippable if disabled)
  if (
    isOn("TUITION_PAYMENT") &&
    charges(student.tuition_fee_charged) &&
    student.tuition_payment_status !== "paid"
  )
    return 4

  // Step 5 → Everything done
  return 5
}

export const useAdmissionStore = create<AdmissionState>()(
  persist(
    (set, get) => ({
      student: null,
      fees: null,
      currentStep: 0,
      enabledStepKeys: getEnabledStepKeys(
        DEFAULT_ADMISSION_STEPS.filter((s) => s.group === "PROCESS")
      ),

      setStudent: (student) => {
        set({ student })
        // Recompute step whenever student data changes
        set({ currentStep: deriveStep(student, get().enabledStepKeys) })
      },

      setFees: (fees) => set({ fees }),

      computeStep: () => {
        const { student, enabledStepKeys } = get()
        set({ currentStep: deriveStep(student, enabledStepKeys) })
      },

      reset: () =>
        set({
          student: null,
          fees: null,
          currentStep: 0,
        }),
    }),
    {
      name: "qhub-admission",
      partialize: (state) => ({
        student: state.student,
        fees: state.fees,
        currentStep: state.currentStep,
      }),
    }
  )
)
