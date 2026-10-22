"use client"

import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"

import { stepRefusalSaid } from "@/modules/registration-form/components/refusal-copy"
import {
  ADD_STEP_LABEL,
  NEW_STEP_TITLE,
  REVIEW_SUBLINE,
  STEPS_NOTE,
  STEPS_TITLE,
  movedStepIds,
  reviewRow,
  stepRows,
} from "@/modules/registration-form/components/step-strip"
import {
  useAddStep,
  useReorderSteps,
} from "@/modules/registration-form/hooks/use-registration-form"
import type { RegistrationStep } from "@/modules/registration-form/types"

const MONO = { fontFamily: "var(--font-geist-mono), monospace" } as const

/**
 * THE STEP STRIP — the Build tab's left column (canvas `:68-86`).
 *
 * THE REVIEW ROW IS A SIBLING OF THE LOOP, not a row in it, which is how both
 * the canvas and the serializer pin it last: there is no reorder or remove
 * control that could reach it, rather than controls that refuse.
 *
 * ↑ AND ↓ ONLY. The canvas draws no drag affordance anywhere — not for steps
 * and not for fields — so this is not a sortable list.
 */
export function StepStrip({
  steps,
  selectedId,
  onSelect,
  mayWrite,
}: {
  steps: RegistrationStep[]
  selectedId: number | "review" | null
  onSelect: (id: number | "review") => void
  mayWrite: boolean
}) {
  const add = useAddStep()
  const reorder = useReorderSteps()

  const rows = stepRows(steps, selectedId)
  const review = reviewRow(steps, selectedId)

  /**
   * THE DRAWN SENTENCE WHERE THERE IS ONE, and the generic line where there
   * is not (B110).
   *
   * The sentence REPLACES the headline rather than sitting under it: B110
   * words these as the whole toast ("A form needs at least one step."), and a
   * generic headline above it would say the same thing twice. Where no
   * sentence is drawn — a framework 422 from a stale step id, a malformed
   * body — the old shape stands, and `envelopeMessage` does have words to
   * show for those.
   */
  const refused = (said: string) => (error: unknown) => {
    const drawn = stepRefusalSaid(error, steps)

    if (drawn !== null) {
      toast.error(drawn)

      return
    }

    toast.error(said, {
      description: envelopeMessage(error, "Nothing was changed."),
    })
  }

  const move = (stepId: number, direction: "up" | "down") => {
    const stepIds = movedStepIds(steps, stepId, direction)

    /*
     * NULL MEANS THE MOVE IS NOT POSSIBLE, and the control that would ask for
     * it is not drawn — so this is a guard rather than a path, and it must not
     * send an unchanged order.
     */
    if (stepIds === null) {
      return
    }

    reorder.mutate(
      { stepIds },
      {
        /*
         * A REORDER CAN BE REFUSED. `CONDITION_MUST_REFERENCE_EARLIER_FIELD`
         * answers 422 when the new order would turn a backward conditional
         * reference into a forward one, and the server rolls the whole order
         * back.
         *
         * B110 DREW ITS SENTENCE, so the toast now names the field the move
         * would strand rather than only saying the move failed. The generic
         * line below is what a framework 422 still gets.
         */
        onError: refused("Those steps were not reordered."),
      }
    )
  }

  const row = (
    key: string,
    content: React.ReactNode,
    active: boolean,
    background: string,
    border: string,
    onClick: () => void
  ) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        background,
        border: `1px solid ${border}`,
        borderRadius: 11,
        padding: "9px 10px",
        cursor: "pointer",
        textAlign: "left",
        width: "100%",
        fontFamily: "inherit",
        color: "var(--txt)",
      }}
    >
      {content}
    </button>
  )

  return (
    <div
      style={{
        flex: "1 1 230px",
        minWidth: 220,
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: 14,
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 600, padding: "2px 4px" }}>
        {STEPS_TITLE}
      </div>
      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt3)",
          padding: "2px 4px 10px",
        }}
      >
        {STEPS_NOTE}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {rows.map((r) =>
          row(
            String(r.id),
            <>
              <span
                style={{
                  ...MONO,
                  fontSize: 11,
                  color: "var(--txt4)",
                  width: 16,
                }}
              >
                {r.n}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    display: "block",
                    fontSize: 13,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {r.title}
                </span>
                <span
                  style={{
                    display: "block",
                    fontSize: 11,
                    color: "var(--txt4)",
                  }}
                >
                  {r.count}
                </span>
              </span>

              {/* `:76-77` — the two move controls, each absent at its end. */}
              {mayWrite && r.upOn ? (
                <span
                  role="button"
                  tabIndex={0}
                  title="Move up"
                  aria-label={`Move ${r.title} up`}
                  onClick={(event) => {
                    event.stopPropagation()
                    move(r.id, "up")
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.stopPropagation()
                      move(r.id, "up")
                    }
                  }}
                  style={{
                    fontSize: 12,
                    color: "var(--txt3)",
                    padding: "2px 5px",
                    cursor: "pointer",
                  }}
                >
                  ↑
                </span>
              ) : null}

              {mayWrite && r.downOn ? (
                <span
                  role="button"
                  tabIndex={0}
                  title="Move down"
                  aria-label={`Move ${r.title} down`}
                  onClick={(event) => {
                    event.stopPropagation()
                    move(r.id, "down")
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.stopPropagation()
                      move(r.id, "down")
                    }
                  }}
                  style={{
                    fontSize: 12,
                    color: "var(--txt3)",
                    padding: "2px 5px",
                    cursor: "pointer",
                  }}
                >
                  ↓
                </span>
              ) : null}
            </>,
            r.active,
            r.background,
            r.border,
            () => onSelect(r.id)
          )
        )}

        {/* `:80-84` — Review & submit, outside the loop. */}
        {row(
          "review",
          <>
            <span
              style={{ ...MONO, fontSize: 11, color: "var(--txt4)", width: 16 }}
            >
              {review.n}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 13, fontWeight: 600 }}>
                Review &amp; submit
              </span>
              <span
                style={{ display: "block", fontSize: 11, color: "var(--txt4)" }}
              >
                {REVIEW_SUBLINE}
              </span>
            </span>
            {/*
              `:83` — the lock. The canvas draws a bare 🔒 at 10px with no
              title and no label; an accessible name has been requested of
              Design rather than invented here, so it is marked decorative
              instead of being given words nobody ruled.
            */}
            <span
              aria-hidden="true"
              style={{ fontSize: 10, color: "var(--txt4)" }}
            >
              🔒
            </span>
          </>,
          review.active,
          review.background,
          review.border,
          () => onSelect("review")
        )}
      </div>

      {mayWrite ? (
        <button
          type="button"
          onClick={() =>
            add.mutate(
              { title: NEW_STEP_TITLE },
              {
                onSuccess: (answer) => {
                  /*
                   * THE NEW STEP IS THE LAST STORED ONE, which the server
                   * guarantees: a step lands last among the stored steps,
                   * immediately before Review & submit. Reading it off the
                   * ANSWER rather than guessing an id is what makes the
                   * selection correct without a second read.
                   */
                  const stored = answer.draft.steps.filter(
                    (step) => typeof step.id === "number"
                  )
                  const landed = stored.at(-1)?.id

                  if (typeof landed === "number") {
                    onSelect(landed)
                  }
                },
                onError: refused("That step was not added."),
              }
            )
          }
          style={{
            marginTop: 10,
            width: "100%",
            fontSize: 12.5,
            fontWeight: 500,
            color: "var(--accent)",
            background: "none",
            border: "1px dashed var(--accent-brd)",
            borderRadius: 11,
            padding: 9,
            textAlign: "center",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          {ADD_STEP_LABEL}
        </button>
      ) : null}
    </div>
  )
}
