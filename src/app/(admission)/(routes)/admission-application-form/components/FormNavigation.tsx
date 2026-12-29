"use client"

import { motion } from "framer-motion"
import { useFormContext } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { ArrowLeft, ArrowRight, Send, Save } from "lucide-react"
import { answersMarkedInRed, FormStep } from "../types/form-types"

interface FormNavigationProps {
  currentStep: FormStep
  currentStepPosition: number
  totalSteps: number
  isSubmitting: boolean
  onNext: () => void
  onPrev: () => void
  onSubmit: () => void
  onSave: () => void
}

export default function FormNavigation({
  currentStep,
  currentStepPosition,
  totalSteps,
  isSubmitting,
  onNext,
  onPrev,
  onSubmit,
  onSave,
}: FormNavigationProps) {
  const isFirst = currentStep === FormStep.PERSONAL_INFO
  const isLast = currentStep === FormStep.REVIEW

  /*
   * B219 §25 ask 5c's foot line.
   *
   * READ HERE RATHER THAN PASSED IN, because this component is already inside
   * the FormProvider and threading the error state down from the page would
   * mean the page re-rendering on every keystroke to feed a line that only
   * this component draws.
   *
   * THE STEP'S OWN ERRORS. "Marked in red" is a claim about what the applicant
   * can see, and they can only see this step — a form-wide count would send
   * somebody hunting a border three steps back.
   */
  const { formState } = useFormContext()
  const marked = answersMarkedInRed(
    currentStep,
    new Set(Object.keys(formState.errors))
  )

  return (
    <motion.div
      className="space-y-3 border-t pt-6"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
    >
      {/* ABOVE THE BUTTONS, which is where a foot line that explains why
          Next did nothing has to sit: under them it is below the fold on a
          long step, beside the very button the applicant just pressed. */}
      {marked !== null && (
        <div style={{ fontSize: 12.5, color: "var(--neg)" }} role="alert">
          {marked}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {!isFirst && (
            <Button
              type="button"
              variant="outline"
              onClick={onPrev}
              disabled={isSubmitting}
            >
              <ArrowLeft className="mr-2 size-4" />
              Previous
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onSave}
            disabled={isSubmitting}
            className="text-muted-foreground"
          >
            <Save className="mr-2 size-4" />
            Save Draft
          </Button>

          {isLast ? (
            <Button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitting}
              className="min-w-35"
            >
              {isSubmitting ? (
                <motion.div
                  className="size-4 rounded-full border-2 border-primary-foreground border-t-transparent"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                />
              ) : (
                <>
                  <Send className="mr-2 size-4" />
                  Submit Application
                </>
              )}
            </Button>
          ) : (
            <Button type="button" onClick={onNext} disabled={isSubmitting}>
              Next
              <ArrowRight className="ml-2 size-4" />
            </Button>
          )}
        </div>

        {/* Progress text */}
        <span className="sr-only">
          Step {currentStepPosition + 1} of {totalSteps}
        </span>
      </div>
    </motion.div>
  )
}
