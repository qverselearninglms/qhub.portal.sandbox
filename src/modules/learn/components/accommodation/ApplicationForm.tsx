"use client"

import {
  BACK,
  CANCEL,
  nextLabel,
  nextStep,
  previousStep,
  REVIEW_STEP,
  stepHint,
  stepIsComplete,
  stepRail,
  type FormDraft,
  type FormStep,
} from "@/modules/learn/data/accommodationForm"
import {
  AccCard,
  OutlineButton,
  PrimaryButton,
} from "@/modules/learn/components/accommodation/controls"
import {
  HallsStep,
  PriorityStep,
  ReviewStep,
  RoommateStep,
  RulesStep,
} from "@/modules/learn/components/accommodation/ApplicationFormSteps"
import type {
  WireMyApplication,
  WireMyCycle,
  WireMyHall,
  WireMyStudent,
} from "@/services/myAccommodationApi"

/**
 * The five-step application form — `acFormOn` / `acF`, template:1274-1338.
 *
 * The card, the step rail over it, the one panel the current step draws, and
 * the footer: Cancel, the hint, Back, and the primary that either advances or
 * submits.
 *
 * FULLY CONTROLLED, AND DELIBERATELY. The draft and the step come in and every
 * change goes back out, because the two things that open this form are a
 * tracker button and an intro button in other components, and the draft one of
 * them seeds (`seedFromApplication`) has to survive being handed over. Nothing
 * here fetches.
 *
 * THE FORM WINS OVER EVERY OTHER STATE ON THIS SCREEN. In the canvas every one
 * of the other six is guarded by `!formOn` (js:667-673), so whatever mounts
 * this draws nothing else while it is up.
 */
export function ApplicationForm({
  cycle,
  halls,
  student,
  application,
  step,
  draft,
  onStep,
  onDraftChange,
  onCancel,
  onSubmit,
}: {
  /** `GET /me/cycle`'s cycle: the hours, the window, and the claimable groups. */
  cycle: WireMyCycle
  /** `GET /me/halls` — the caller's own catalogue, in the server's order. */
  halls: WireMyHall[]
  /** The caller's own level and matric, for the claim copy and the self-check. */
  student: WireMyStudent
  /**
   * The application being edited, or null for a first submit.
   *
   * READ FOR THE PRIMARY'S LABEL ONLY — "Save changes" against a `SUBMITTED`
   * application, "Submit application" otherwise. The draft it was seeded from
   * is the caller's to build; this component does not re-seed from it, because
   * re-seeding mid-edit would throw away what the student had typed.
   */
  application: WireMyApplication | null
  step: FormStep
  draft: FormDraft
  onStep: (next: FormStep) => void
  onDraftChange: (next: FormDraft) => void
  /** Clears the draft and the step (js:713). */
  onCancel: () => void
  /** POST on a first submit, PUT on an edit — `submitBody` / `editBody`. */
  onSubmit: () => void
}) {
  const ready = stepIsComplete(draft, step, student.matric)

  return (
    <AccCard>
      <div style={{ display: "flex", gap: 10 }}>
        {stepRail(step).map((entry) => (
          <div key={entry.label} style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                height: 3,
                borderRadius: 999,
                background: entry.bar,
              }}
            />
            <div
              style={{
                fontSize: 12,
                fontWeight: entry.weight,
                color: entry.color,
                marginTop: 7,
              }}
            >
              {entry.label}
            </div>
          </div>
        ))}
      </div>

      {step === 0 ? (
        <HallsStep halls={halls} draft={draft} onDraftChange={onDraftChange} />
      ) : null}

      {step === 1 ? (
        <PriorityStep
          cycle={cycle}
          level={student.level}
          draft={draft}
          onDraftChange={onDraftChange}
        />
      ) : null}

      {step === 2 ? (
        <RoommateStep
          draft={draft}
          ownMatric={student.matric}
          onDraftChange={onDraftChange}
        />
      ) : null}

      {step === 3 ? (
        <RulesStep cycle={cycle} draft={draft} onDraftChange={onDraftChange} />
      ) : null}

      {step === 4 ? <ReviewStep halls={halls} draft={draft} /> : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 22,
          paddingTop: 16,
          borderTop: "1px solid var(--line)",
        }}
      >
        <button
          type="button"
          onClick={onCancel}
          style={{
            border: 0,
            font: "inherit",
            textAlign: "left",
            cursor: "pointer",
            background: "transparent",
            fontSize: 13,
            color: "var(--txt3)",
            padding: "10px 6px",
          }}
        >
          {CANCEL}
        </button>

        <div
          style={{
            marginLeft: "auto",
            fontSize: 12,
            color: "var(--txt4)",
          }}
        >
          {stepHint(draft, step, student.matric)}
        </div>

        {step > 0 ? (
          <OutlineButton
            label={BACK}
            onClick={() => onStep(previousStep(step))}
          />
        ) : null}

        {/*
          The primary advances until the review and submits from it — the
          canvas's own `if (step < 4) { step + 1; return; }`. It is inert until
          the step is complete, as `btn(stepOk)` draws it: the drawn handler
          returns early, so the dim state is genuinely nothing.
        */}
        <PrimaryButton
          label={nextLabel(step, application)}
          enabled={ready}
          onClick={() => {
            if (step < REVIEW_STEP) {
              onStep(nextStep(step))

              return
            }

            onSubmit()
          }}
        />
      </div>
    </AccCard>
  )
}
