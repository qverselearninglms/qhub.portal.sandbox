"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useForm, type UseFormReturn } from "react-hook-form"
import { toast } from "sonner"
import { errorMessage } from "@/lib/api-error"
import { formStorage } from "@/lib/storage"
import { useAcademicSessions } from "@/hooks/useAcademicSessions"
import {
  fetchMyProfile,
  submitApplication,
} from "../services/application-submit.service"
import {
  personalInfoSchema,
  sponsorInfoSchema,
  nextOfKinSchema,
  documentsSchema,
  qualificationFieldsSchema,
  examSittingSchema,
  qualificationDocumentsSchema,
  programSelectionSchema,
  odlProgramSchema,
} from "../schema/admission-schema"
import {
  FormStep,
  FORM_STORAGE_KEY,
  STEP_STORAGE_KEY,
  DEFAULT_FORM_VALUES,
  STEP_FIELDS,
  FORM_STEPS,
  firstStepWithError,
  stepsInForce,
  labelFor,
  sentenceList,
  type FormDefaultValues,
} from "../types/form-types"

// ─── Per-step schema resolver map ────────────────────────────────────────────
const STEP_SCHEMAS = {
  [FormStep.PERSONAL_INFO]: personalInfoSchema,
  [FormStep.SPONSOR_INFO]: sponsorInfoSchema,
  [FormStep.NEXT_OF_KIN]: nextOfKinSchema,
  [FormStep.DOCUMENTS]: documentsSchema,
  [FormStep.QUALIFICATION_FIELDS]: qualificationFieldsSchema,
  [FormStep.EXAM_SITTING]: examSittingSchema,
  [FormStep.QUALIFICATION_DOCUMENTS]: qualificationDocumentsSchema,
  [FormStep.PROGRAM_SELECTION]: programSelectionSchema,
} as const

export interface UseAdmissionFormReturn {
  form: UseFormReturn<FormDefaultValues>
  currentStep: FormStep
  activeSteps: FormStep[]
  totalSteps: number
  completedSteps: Set<FormStep>
  isLoading: boolean
  isSubmitting: boolean
  isSubmitted: boolean
  goToStep: (step: FormStep) => void
  nextStep: () => Promise<boolean>
  prevStep: () => void
  submitForm: () => Promise<void>
  saveProgress: () => Promise<void>
  resetForm: () => Promise<void>
  isStepValid: (step: FormStep) => boolean
  getStepErrors: (step: FormStep) => string[]
  direction: 1 | -1
}

export function useAdmissionForm(): UseAdmissionFormReturn {
  const [currentStep, setCurrentStep] = useState<FormStep>(
    FormStep.PERSONAL_INFO
  )
  const [completedSteps, setCompletedSteps] = useState<Set<FormStep>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const hasLoadedRef = useRef(false)
  const skipNextAutoSaveRef = useRef(true)

  const { data: sessions } = useAcademicSessions()
  const activeSessionId = useMemo(
    () => sessions?.find((s) => s.isActive)?.id ?? null,
    [sessions]
  )
  const form = useForm<FormDefaultValues>({
    defaultValues: DEFAULT_FORM_VALUES,
    mode: "onTouched",
  })

  /*
   * ─── Steps in force, for THIS applicant — see stepsInForce ───
   *
   * Watched rather than read once: the two answers that decide the walk are
   * collected on a step the applicant is standing on, so ticking "I have my
   * result" has to add the sitting steps to the walk immediately, not on the
   * next mount.
   *
   * Still asks no one for anything — `stepsInForce` takes two form values and
   * no config, which is the lesson payment-path.test.ts pins.
   *
   * DECLARED AFTER `useForm`, which is not a style choice: `form.watch` reads
   * the instance, so the walk cannot be computed above the thing it watches.
   */
  const hasSponsor = form.watch("has_sponsor")
  const awaitingResult = form.watch("awaiting_result")

  const activeSteps = useMemo(
    () => stepsInForce({ hasSponsor, awaitingResult }),
    [hasSponsor, awaitingResult]
  )
  const totalSteps = activeSteps.length

  /*
   * If a step outside the walk was reached or saved before, snap to the
   * nearest one in force.
   *
   * This now also carries an applicant whose ANSWER changed the walk: ticking
   * "I am awaiting my result" while standing on Exam Sitting removes the step
   * underneath them, and this moves them forward rather than leaving them on a
   * screen the walk no longer contains.
   */
  useEffect(() => {
    if (isLoading || activeSteps.includes(currentStep)) return
    const fallback =
      activeSteps.find((s) => s > currentStep) ??
      activeSteps[activeSteps.length - 1] ??
      FormStep.PERSONAL_INFO
    setCurrentStep(fallback)
  }, [activeSteps, currentStep, isLoading])

  // ─── Load persisted data on mount ────────────────────────────────────────
  useEffect(() => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true

    const loadSavedData = async () => {
      try {
        const savedData = await formStorage.loadFormData(FORM_STORAGE_KEY)
        if (savedData) {
          const dataWithDefaults = {
            ...DEFAULT_FORM_VALUES,
            ...savedData,
          } as FormDefaultValues
          form.reset(dataWithDefaults)
          toast.success("Your previous progress has been restored.")
        }

        const savedStep = localStorage.getItem(STEP_STORAGE_KEY)
        if (savedStep !== null) {
          const step = Number(savedStep)
          if (step >= 0 && step <= FormStep.REVIEW) {
            setCurrentStep(step as FormStep)
          }
        }

        const savedCompleted = localStorage.getItem(
          `${STEP_STORAGE_KEY}_completed`
        )
        if (savedCompleted) {
          const parsed = JSON.parse(savedCompleted) as number[]
          setCompletedSteps(new Set(parsed as FormStep[]))
        }
      } catch (error) {
        console.error("Failed to load saved form data:", error)
      } finally {
        setIsLoading(false)
        // Skip the auto-save that fires when isLoading transitions to false
        // since we just loaded data — no need to immediately write it back
        skipNextAutoSaveRef.current = true
      }
    }

    loadSavedData()
  }, [form])

  // ─── Save progress to IndexedDB ─────────────────────────────────────────
  const saveProgress = useCallback(async () => {
    if (typeof window === "undefined") return

    try {
      const values = form.getValues()

      // Sanitize: replace undefined values with null for IndexedDB compatibility
      // and keep File instances intact (storage.ts handles file extraction)
      const sanitized: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(values)) {
        if (value === undefined) {
          sanitized[key] = null
        } else {
          sanitized[key] = value
        }
      }

      await formStorage.saveFormData(FORM_STORAGE_KEY, sanitized)
      localStorage.setItem(STEP_STORAGE_KEY, String(currentStep))
      localStorage.setItem(
        `${STEP_STORAGE_KEY}_completed`,
        JSON.stringify([...completedSteps])
      )
    } catch (error) {
      console.warn("Failed to save progress:", error)
    }
  }, [form, currentStep, completedSteps])

  // ─── Auto-save on step change ────────────────────────────────────────────
  useEffect(() => {
    if (!isLoading) {
      // Skip the redundant save right after initial load
      if (skipNextAutoSaveRef.current) {
        skipNextAutoSaveRef.current = false
        return
      }
      saveProgress()
    }
  }, [currentStep, isLoading, saveProgress])

  // ─── Validate current step fields ────────────────────────────────────────
  const validateCurrentStep = useCallback(async (): Promise<boolean> => {
    if (currentStep === FormStep.REVIEW) return true

    // Skip document validation when awaiting results
    if (
      currentStep === FormStep.QUALIFICATION_DOCUMENTS &&
      form.getValues("awaiting_result")
    ) {
      return true
    }

    const stepSchema = STEP_SCHEMAS[currentStep as keyof typeof STEP_SCHEMAS]
    if (!stepSchema) return true

    const fields = STEP_FIELDS[currentStep]
    const values = form.getValues()

    // Extract only this step's field values
    const stepValues: Record<string, unknown> = {}
    fields.forEach((field) => {
      stepValues[field] = values[field as keyof FormDefaultValues]
    })

    const result = await stepSchema.safeParseAsync(stepValues)

    if (!result.success) {
      // Map errors to react-hook-form
      result.error.issues.forEach((issue) => {
        const fieldPath = issue.path.join(".") as keyof FormDefaultValues
        form.setError(fieldPath, { message: issue.message })
      })
      return false
    }

    // Clear step errors
    fields.forEach((field) => {
      form.clearErrors(field as keyof FormDefaultValues)
    })

    return true
  }, [currentStep, form])

  // ─── Navigation (moves along ACTIVE_FORM_STEPS, not raw +/-1) ─
  const nextStep = useCallback(async (): Promise<boolean> => {
    const isValid = await validateCurrentStep()
    if (!isValid) {
      /*
       * The same complaint as submit's, one screen smaller. "Please fix the
       * errors before proceeding" tells somebody nothing they did not already
       * know — the errors are on screen, and what they want is to be told
       * WHICH answer. The fields are already marked inline by
       * `validateCurrentStep`; this names them so the message is useful even
       * when one has scrolled out of view.
       */
      const here = (STEP_FIELDS[currentStep] ?? [])
        .filter(
          (field) =>
            form.getFieldState(field as keyof FormDefaultValues).invalid
        )
        .map(labelFor)

      toast.error(
        here.length === 0
          ? "Please check your answers on this page before moving on."
          : `Please check ${sentenceList(here)} before moving on.`
      )

      return false
    }

    setCompletedSteps((prev) => new Set([...prev, currentStep]))
    setDirection(1)

    const idx = activeSteps.indexOf(currentStep)
    if (idx !== -1 && idx < activeSteps.length - 1) {
      setCurrentStep(activeSteps[idx + 1])
    }

    await saveProgress()
    return true
  }, [form, currentStep, activeSteps, validateCurrentStep, saveProgress])

  const prevStep = useCallback(() => {
    const idx = activeSteps.indexOf(currentStep)
    if (idx > 0) {
      setDirection(-1)
      setCurrentStep(activeSteps[idx - 1])
    }
  }, [currentStep, activeSteps])

  const goToStep = useCallback(
    (step: FormStep) => {
      if (!activeSteps.includes(step)) return
      const currentIdx = activeSteps.indexOf(currentStep)
      const targetIdx = activeSteps.indexOf(step)
      // Only allow going to completed steps or the current step + 1 (within active steps)
      if (
        targetIdx <= currentIdx ||
        completedSteps.has(step) ||
        targetIdx === currentIdx + 1
      ) {
        setDirection(targetIdx > currentIdx ? 1 : -1)
        setCurrentStep(step)
      }
    },
    [currentStep, activeSteps, completedSteps]
  )

  // ─── Check if a step has valid data ──────────────────────────────────────
  const isStepValid = useCallback(
    (step: FormStep): boolean => {
      if (step === FormStep.REVIEW) return true

      const stepSchema = STEP_SCHEMAS[step as keyof typeof STEP_SCHEMAS]
      if (!stepSchema) return true

      const fields = STEP_FIELDS[step]
      const values = form.getValues()

      const stepValues: Record<string, unknown> = {}
      fields.forEach((field) => {
        stepValues[field] = values[field as keyof FormDefaultValues]
      })

      const result = stepSchema.safeParse(stepValues)
      return result.success
    },
    [form]
  )

  // ─── Get step-specific errors ────────────────────────────────────────────
  const getStepErrors = useCallback(
    (step: FormStep): string[] => {
      const fields = STEP_FIELDS[step]
      const errors = form.formState.errors
      const stepErrors: string[] = []

      fields.forEach((field) => {
        const error = errors[field as keyof FormDefaultValues]
        if (error?.message) {
          stepErrors.push(error.message as string)
        }
      })

      return stepErrors
    },
    [form.formState.errors]
  )

  // ─── Submit full form ────────────────────────────────────────────────────
  const submitForm = useCallback(async () => {
    setIsSubmitting(true)
    try {
      const values = form.getValues()
      const result = await odlProgramSchema.safeParseAsync(values)

      if (!result.success) {
        result.error.issues.forEach((issue) => {
          const fieldPath = issue.path.join(".") as keyof FormDefaultValues
          form.setError(fieldPath, { message: issue.message })
        })

        /*
         * ===================================================================
         * SAY WHAT IS WRONG, AND GO TO IT
         * ===================================================================
         * `setError` above marks the failing fields, and submit is pressed
         * from the REVIEW step, where none of those fields is on screen. So
         * every message it writes lands on an unmounted step: the person saw
         * "fix all errors before submitting" and then could not find a single
         * error anywhere, because the only full list went to `console.warn`.
         *
         * Validation here is whole-form (`odlProgramSchema`), unlike
         * `nextStep`, which checks one step at a time and leaves its errors on
         * the step you are looking at. That difference is the whole bug.
         *
         * So: find the first ACTIVE step that owns a failing field and move
         * there, which makes the messages `setError` just wrote visible where
         * they belong.
         */
        const failed = new Set(
          result.error.issues
            .map((issue) => String(issue.path[0] ?? ""))
            .filter((name) => name !== "")
        )

        /*
         * Issues with no path at all are form-level — a cross-field rule
         * rather than one answer. No step owns them and no field can show
         * them, so their own sentences are the only thing a person can act
         * on, and they are quoted rather than counted.
         */
        const formLevel = result.error.issues
          .filter((issue) => issue.path.length === 0)
          .map((issue) => issue.message)

        const firstBadStep = firstStepWithError(failed, activeSteps)

        /*
         * ===================================================================
         * THE MESSAGE NAMES THINGS AN APPLICANT RECOGNISES
         * ===================================================================
         * This read "This cannot be submitted yet: first_sitting_type,
         * first_sitting_year, first_sitting_exam_number, first_sitting_result"
         * — four column names, to somebody filling in a form about their
         * WAEC results. `labelFor` gives the words the step itself draws
         * ("Exam type", "Exam year"), and `sentenceList` joins them the way a
         * person would say them.
         *
         * Only the fields on the step being OPENED are named, not all of
         * them: the applicant is about to look at that screen, and listing
         * answers belonging to two screens they cannot see yet is the same
         * mistake in a politer voice. If more remains afterwards the sentence
         * says so, so nobody thinks one fix is the end of it.
         */
        if (firstBadStep !== undefined) {
          const title =
            FORM_STEPS.find((step) => step.id === firstBadStep)?.title ??
            "an earlier step"

          if (firstBadStep !== currentStep) {
            setDirection(-1)
            setCurrentStep(firstBadStep)
          }

          const here = (STEP_FIELDS[firstBadStep] ?? [])
            .filter((field) => failed.has(field))
            .map(labelFor)

          const what = sentenceList(here)
          const more = failed.size - here.length

          toast.error(
            more > 0
              ? `Let's sort out ${title} first: ${what}. There's a little more after that.`
              : `Almost there — please check ${what}, on ${title}.`
          )
        } else if (formLevel.length > 0) {
          // A cross-field rule writes its own sentence, already in English.
          toast.error(formLevel.join(" "))
        } else {
          /*
           * A failing field that belongs to no step is invisible AND
           * unreachable, so the message has to name it in plain words and say
           * where to turn — there is no screen to send anybody to. The exam
           * sitting case that produced this is fixed at its root by
           * `stepsInForce`; this stays for whatever reaches it next.
           */
          toast.error(
            `We still need ${sentenceList([...failed].map(labelFor))} before this can be submitted. If you can't find where to enter that, please contact the admissions office.`
          )
        }

        return
      }

      if (!activeSessionId) {
        toast.error(
          "No active academic session found. Please contact admissions."
        )
        return
      }

      const profile = await fetchMyProfile()
      await submitApplication(values, profile, activeSessionId)

      await formStorage.clearFormData(FORM_STORAGE_KEY)
      localStorage.removeItem(STEP_STORAGE_KEY)
      localStorage.removeItem(`${STEP_STORAGE_KEY}_completed`)
      setIsSubmitted(true)
    } catch (error) {
      console.error("Submission failed:", error)
      toast.error(
        errorMessage(error, "Failed to submit application. Please try again.")
      )
    } finally {
      setIsSubmitting(false)
    }
  }, [form, activeSessionId, activeSteps, currentStep])

  // ─── Reset form ──────────────────────────────────────────────────────────
  const resetForm = useCallback(async () => {
    form.reset(DEFAULT_FORM_VALUES)
    setCurrentStep(FormStep.PERSONAL_INFO)
    setCompletedSteps(new Set())
    await formStorage.clearFormData(FORM_STORAGE_KEY)
    localStorage.removeItem(STEP_STORAGE_KEY)
    localStorage.removeItem(`${STEP_STORAGE_KEY}_completed`)
    toast.info("Form has been reset.")
  }, [form])

  return {
    form,
    currentStep,
    activeSteps,
    totalSteps,
    completedSteps,
    isLoading,
    isSubmitting,
    isSubmitted,
    goToStep,
    nextStep,
    prevStep,
    submitForm,
    saveProgress,
    resetForm,
    isStepValid,
    getStepErrors,
    direction,
  }
}
