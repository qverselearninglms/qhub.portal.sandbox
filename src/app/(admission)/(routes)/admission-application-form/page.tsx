"use client"

import { FormProvider } from "react-hook-form"
import { AnimatePresence, motion } from "framer-motion"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useAdmissionForm } from "./hooks/useAdmissionForm"
import FormStepIndicator from "./components/FormStepIndicator"
import "./components/admission-field-tokens.css"
import FormNavigation from "./components/FormNavigation"
import SuccessModal from "./components/SuccessModal"
import {
  PersonalInfoStep,
  SponsorInfoStep,
  NextOfKinStep,
  DocumentsStep,
  QualificationFieldsStep,
  ExamSittingStep,
  QualificationDocumentsStep,
  ProgramSelectionStep,
  ReviewStep,
} from "./components/steps"
import { FormStep } from "./types/form-types"

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -300 : 300,
    opacity: 0,
  }),
}

function FormLoadingSkeleton() {
  return (
    <div className="space-y-6 p-6">
      <div className="flex justify-center gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="size-10 rounded-full" />
        ))}
      </div>
      <div className="space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <Skeleton className="h-10" />
        <Skeleton className="h-24" />
      </div>
    </div>
  )
}

function StepRenderer({
  step,
  activeSteps,
  completedSteps,
  onEditStep,
}: {
  step: FormStep
  activeSteps: FormStep[]
  completedSteps: Set<FormStep>
  onEditStep: (step: FormStep) => void
}) {
  switch (step) {
    case FormStep.PERSONAL_INFO:
      return <PersonalInfoStep />
    case FormStep.SPONSOR_INFO:
      return <SponsorInfoStep />
    case FormStep.NEXT_OF_KIN:
      return <NextOfKinStep />
    case FormStep.DOCUMENTS:
      return <DocumentsStep />
    case FormStep.QUALIFICATION_FIELDS:
      return <QualificationFieldsStep />
    case FormStep.EXAM_SITTING:
      return <ExamSittingStep />
    case FormStep.QUALIFICATION_DOCUMENTS:
      return <QualificationDocumentsStep />
    case FormStep.PROGRAM_SELECTION:
      return <ProgramSelectionStep />
    case FormStep.REVIEW:
      return (
        <ReviewStep
          activeSteps={activeSteps}
          completedSteps={completedSteps}
          onEditStep={onEditStep}
        />
      )
    default:
      return null
  }
}

export default function AdmissionApplicationFormPage() {
  const {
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
    direction,
  } = useAdmissionForm()

  const currentStepPosition = activeSteps.indexOf(currentStep)

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8">
        <Card>
          <FormLoadingSkeleton />
        </Card>
      </div>
    )
  }

  return (
    /*
     * `qhub-admission-form` CARRIES THE DRAWN TOKENS to the stepper and the
     * card, which are not fields and so are outside `qhub-admission-field`'s
     * scope. Same values, one extra selector in the token file — not a second
     * copy of them.
     */
    <div className="qhub-admission-form mx-auto max-w-7xl px-4 py-8">
      {/* Header */}
      <motion.div
        className="mb-8 text-center"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Admission Application Form
        </h1>
        <p className="mt-2 text-muted-foreground">
          Complete all steps below to submit your application. Your progress is
          automatically saved.
        </p>
      </motion.div>

      {/*
       * THE RAIL IS THE PROGRESS. A thin bar stood here and a right-aligned
       * "Step 3 of 7" below it, with the stepper under that — three drawings
       * of one fact. The canvas has one rail, and puts the step's number
       * inside the card (`stepNo`), which is where it is now.
       */}
      <FormStepIndicator
        currentStep={currentStep}
        activeSteps={activeSteps}
        completedSteps={completedSteps}
        onStepClick={goToStep}
      />

      {/* Form Content */}
      <FormProvider {...form}>
        <form onSubmit={(e) => e.preventDefault()}>
          {/*
           * THE DRAWN CARD — canvas `:73`: an 18px radius, the stylesheet's
           * own card shadow, and 22/22/18 padding.
           *
           * `--surface-card`, NOT shadcn's `--card`. Pass 2 read `--card`
           * directly, reasoning that it already means "card background" in
           * this app so the canvas's own `background: var(--card)` would come
           * through. It did not: the canvas's `--card` is a literal #FFFFFF,
           * while shadcn's is theme-aware — so the card went dark while every
           * text token in admission-field-tokens.css stayed light-only, and
           * the current step's label was near-black on near-black. That sheet
           * now carries the canvas's value under a name nothing collides with,
           * plus the dark palette from the builder canvas.
           */}
          <div
            style={{
              background: "var(--surface-card)",
              borderRadius: 18,
              boxShadow: "var(--shadow-card)",
              marginTop: 14,
              padding: "22px 22px 18px",
            }}
          >
            {/*
             * `stepNo` — canvas `:74`. 11px, mono, wide letter-spacing, in the
             * brand colour. This is the line that used to sit outside the card
             * as muted right-aligned text.
             */}
            <div
              style={{
                fontSize: 11,
                fontFamily: "'Geist Mono', monospace",
                letterSpacing: "0.08em",
                color: "var(--primary)",
              }}
            >
              {`Step ${currentStepPosition + 1} of ${totalSteps}`}
            </div>
            <div className="min-h-100 overflow-hidden pt-1">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={currentStep}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{
                    duration: 0.35,
                    ease: [0.25, 0.46, 0.45, 0.94],
                  }}
                >
                  <StepRenderer
                    step={currentStep}
                    activeSteps={activeSteps}
                    completedSteps={completedSteps}
                    onEditStep={goToStep}
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Navigation */}
            <div>
              <FormNavigation
                currentStep={currentStep}
                currentStepPosition={currentStepPosition}
                totalSteps={totalSteps}
                isSubmitting={isSubmitting}
                onNext={nextStep}
                onPrev={prevStep}
                onSubmit={submitForm}
                onSave={saveProgress}
              />
            </div>
          </div>
        </form>
      </FormProvider>

      {/* Success Modal */}
      <SuccessModal isOpen={isSubmitted} />
    </div>
  )
}
