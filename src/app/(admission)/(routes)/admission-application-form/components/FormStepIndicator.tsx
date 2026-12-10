"use client"

import { FORM_STEPS, type FormStep } from "../types/form-types"

interface FormStepIndicatorProps {
  currentStep: FormStep
  activeSteps: FormStep[]
  completedSteps: Set<FormStep>
  onStepClick: (step: FormStep) => void
}

/**
 * THE DRAWN PROGRESS RAIL — canvas `Registration Form.dc.html:58-68`.
 *
 * B204 ask 4: pass 2 is "the existing shell, with the applicant navigation and
 * the form's stepper and card from the canvas inside it."
 *
 * WHAT THIS REPLACES, and why it is a replacement rather than a restyle: a row
 * of 40px circles, each with its own icon, a spring-animated tick, a label, a
 * connector line that filled on completion, and a ring that pulsed on the
 * current step for ever (`repeat: Infinity`). None of it is in the canvas, and
 * at seven steps the row scrolled sideways on a phone.
 *
 * THE RAIL IS ALSO THE PROGRESS BAR. The page drew a separate thin bar above
 * this and a "Step 3 of 7" line below it; the canvas has neither, because the
 * bars themselves are the progress and the step's own number is drawn inside
 * the card (`stepNo`). Three indicators of one thing became one.
 *
 * EVERY VALUE BELOW IS THE CANVAS'S `prog` MAPPING, kept in its own order:
 *
 *   bar:    i <= step ? brand : var(--line-strong)
 *   colour: i === step ? --txt : i < step ? --txt2 : --txt4
 *   weight: i === step ? 600 : 500
 *   cursor: i <= reached ? pointer : default
 *
 * The canvas writes the bar as `i < step ? brand : i === step ? brand : line`,
 * whose two branches are the same colour; it is `<=` here, which is the same
 * rail with one fewer branch.
 */
export default function FormStepIndicator({
  currentStep,
  activeSteps,
  completedSteps,
  onStepClick,
}: FormStepIndicatorProps) {
  const steps = FORM_STEPS.filter((step) => activeSteps.includes(step.id))
  const at = steps.findIndex((step) => step.id === currentStep)

  return (
    <div
      style={{
        background: "var(--surface-card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "14px 16px",
      }}
    >
      <div style={{ display: "flex", gap: 6 }}>
        {steps.map((step, index) => {
          const done = completedSteps.has(step.id)
          const current = index === at
          /*
           * REACHED, which is what the canvas gates the click on — not
           * "completed". A step already visited is reachable even if it was
           * left incomplete, and the step being filled in is reachable by
           * definition; without the second arm the current step was itself
           * unclickable.
           */
          const reached = done || index <= at

          return (
            <button
              key={step.id}
              type="button"
              title={step.title}
              aria-current={current ? "step" : undefined}
              onClick={() => reached && onStepClick(step.id)}
              disabled={!reached}
              style={{
                flex: 1,
                minWidth: 0,
                cursor: reached ? "pointer" : "default",
                background: "none",
                border: "none",
                padding: 0,
                textAlign: "left",
                fontFamily: "inherit",
              }}
            >
              <div
                style={{
                  height: 4,
                  borderRadius: 999,
                  background:
                    index <= at ? "var(--primary)" : "var(--line-strong)",
                }}
              />
              <div
                style={{
                  fontSize: 11,
                  fontWeight: current ? 600 : 500,
                  color: current
                    ? "var(--txt)"
                    : index < at
                      ? "var(--txt2)"
                      : "var(--txt4)",
                  marginTop: 6,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {step.title}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
