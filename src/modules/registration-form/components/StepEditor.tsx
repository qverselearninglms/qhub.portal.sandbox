"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/modules/registration-form/components/ConfirmDialog"
import {
  type Confirm,
  confirmStepRemove,
} from "@/modules/registration-form/components/confirm-dialog"

import { envelopeMessage } from "@/lib/api-error"

import { stepRefusalSaid } from "@/modules/registration-form/components/refusal-copy"
import {
  PALETTE_HEADING,
  addableChips,
  newFieldPayload,
} from "@/modules/registration-form/components/field-palette"
import {
  FIELDS_EMPTY,
  fieldRows,
  movedFieldIds,
} from "@/modules/registration-form/components/field-rows"
import {
  STEP_DESCRIPTION_PLACEHOLDER,
  canRemoveStep,
  lockedFieldsNote,
  removedStepToast,
  selectionAfterRemoval,
} from "@/modules/registration-form/components/step-strip"
import {
  useAddField,
  useRemoveStep,
  useReorderFields,
  useUpdateStep,
} from "@/modules/registration-form/hooks/use-registration-form"
import type {
  RegistrationPaletteRow,
  RegistrationStep,
} from "@/modules/registration-form/types"

/**
 * THE STEP EDITOR CARD — the Build tab's middle column header (canvas
 * `:92-97`).
 *
 * RENAME AND REMOVE LIVE HERE, not on the strip rows, which carry only the
 * selection and the two move controls. The field list that sits under this in
 * the canvas is S9A.2b and S9A.2c.
 *
 * THE TWO TEXT FIELDS COMMIT ON BLUR, not on every keystroke. The canvas
 * writes to localStorage on change, which a PATCH per character is not — and
 * both keys are `sometimes` server-side, so each commit sends ONE key and
 * leaves the other column alone.
 *
 * THE CALLER KEYS THIS BY STEP ID, which is what makes the two drafts correct
 * across a selection change. The first version synced them in an effect and
 * eslint's `react-hooks/set-state-in-effect` was right to refuse it: besides
 * being the wrong shape, that effect also re-ran whenever the SERVER's title
 * changed, so a draft read landing mid-sentence would have clobbered what the
 * registrar was typing. Remounting resets both from props and cannot.
 */
export function StepEditor({
  step,
  steps,
  palette,
  fieldId,
  onPickField,
  onSelect,
  mayWrite,
}: {
  step: RegistrationStep & { id: number }
  steps: RegistrationStep[]
  /** The served palette rows — the chip row is drawn from these. */
  palette: RegistrationPaletteRow[]
  /** Which field the inspector is on, and how to change it. */
  fieldId: number | null
  onPickField: (id: number) => void
  onSelect: (id: number | "review") => void
  mayWrite: boolean
}) {
  const update = useUpdateStep()
  const remove = useRemoveStep()
  const addField = useAddField()
  const reorderFields = useReorderFields()

  const [title, setTitle] = useState(step.title)

  /** Set while the removal is being confirmed, null when it is not (B113.1). */
  const [confirming, setConfirming] = useState<Confirm | null>(null)

  /** The control the dialog hands focus back to on close (B113.2 §3). */
  const removeButton = useRef<HTMLButtonElement | null>(null)
  const [description, setDescription] = useState(step.description ?? "")

  /**
   * THE DRAWN SENTENCE WHERE THERE IS ONE (B110), and the generic line where
   * there is not.
   *
   * REORDERING FIELDS CAN RAISE THE SAME CONDITIONAL REFUSAL AS REORDERING
   * STEPS: `reassertConditions()` runs over the whole form for both, so a
   * field moved above the answer it depends on is refused here too, and it
   * earns the same sentence. A framework 422 — a stale step id, a malformed
   * body — still carries words of its own worth showing.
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

  const commit = (patch: { title?: string; description?: string | null }) => {
    update.mutate(
      { stepId: step.id, patch },
      { onError: refused("That step was not saved.") }
    )
  }

  const moveField = (fieldId: number, direction: "up" | "down") => {
    const fieldIds = movedFieldIds(step.fields, fieldId, direction)

    /* Null means the move is impossible, and its control is not drawn. */
    if (fieldIds === null) {
      return
    }

    reorderFields.mutate(
      { stepId: step.id, fieldIds },
      { onError: refused("Those fields were not reordered.") }
    )
  }

  const note = lockedFieldsNote(step)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 18px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => {
            /* An unchanged title sends nothing. */
            if (title !== step.title) {
              commit({ title })
            }
          }}
          disabled={!mayWrite}
          aria-label="Step title"
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 18,
            fontWeight: 600,
            color: "var(--txt)",
            background: "transparent",
            border: "1px solid transparent",
            borderRadius: 9,
            padding: "4px 6px",
            marginLeft: -7,
            fontFamily: "inherit",
          }}
        />

        {/*
          `:94` — Remove step, drawn only when the server would accept it.
          Both cases it would refuse are prevented here instead:
          `STEP_HOLDS_LOCKED_FIELDS` and `LAST_STEP_CANNOT_BE_REMOVED`, neither
          of which has a drawn sentence.
        */}
        {mayWrite && canRemoveStep(step, steps) ? (
          <button
            type="button"
            /*
             * IT ASKS FIRST (B113.1), and the question counts the step's own
             * fields because they go with it. No Undo: the DELETE cascades to
             * those fields, and replaying it would mint new ids and orphan
             * every conditional pointing at them.
             */
            onClick={() =>
              setConfirming(confirmStepRemove(step.title, step.fields.length))
            }
            style={{
              fontSize: 12,
              color: "var(--neg)",
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
            ref={removeButton}
          >
            Remove step
          </button>
        ) : null}
      </div>

      <input
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        onBlur={() => {
          if (description !== (step.description ?? "")) {
            /*
             * EMPTY CLEARS IT, which is what `nullable` is for — sending ""
             * would store an empty string where the column means "no
             * description".
             */
            commit({
              description: description.trim() === "" ? null : description,
            })
          }
        }}
        disabled={!mayWrite}
        placeholder={STEP_DESCRIPTION_PLACEHOLDER}
        aria-label="Step description"
        style={{
          width: "100%",
          fontSize: 13,
          color: "var(--txt2)",
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "9px 11px",
          marginTop: 6,
          fontFamily: "inherit",
        }}
      />

      {/* `:97` — the note beside the hidden Remove control. */}
      {note === null ? null : (
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
          {note}
        </div>
      )}

      {/*
        THE FIELD LIST. Before this the card said "This step's fields are not
        built yet." — invented copy that was FALSE in every state where the
        step had fields, and sat next to a strip row counting them. The
        canvas's own sentence for a genuinely empty step is the one below.
      */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 7,
          marginTop: 14,
        }}
      >
        {step.fields.length === 0 ? (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt4)",
              border: "1px dashed var(--line-strong)",
              borderRadius: 12,
              padding: 16,
              textAlign: "center",
            }}
          >
            {FIELDS_EMPTY}
          </div>
        ) : null}

        {fieldRows(step.fields, palette, fieldId).map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onPickField(row.id)}
            aria-pressed={row.active}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              background: row.background,
              border: `1px solid ${row.border}`,
              borderRadius: 12,
              padding: "10px 12px",
              cursor: "pointer",
              textAlign: "left",
              width: "100%",
              fontFamily: "inherit",
              color: "var(--txt)",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-geist-mono), monospace",
                fontSize: 10,
                color: "var(--txt3)",
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 6,
                padding: "3px 6px",
                whiteSpace: "nowrap",
              }}
            >
              {row.type}
            </span>

            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.label}
              </span>

              <span
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  marginTop: 3,
                }}
              >
                {row.tags.map((tag) => (
                  <span
                    key={tag.text}
                    style={{
                      fontFamily: "var(--font-geist-mono), monospace",
                      fontSize: 9,
                      letterSpacing: ".06em",
                      padding: "2px 6px",
                      borderRadius: 999,
                      color: tag.color,
                      background: tag.background,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tag.text}
                  </span>
                ))}
              </span>
            </span>

            {(["up", "down"] as const).map((direction) =>
              mayWrite && (direction === "up" ? row.upOn : row.downOn) ? (
                <span
                  key={direction}
                  role="button"
                  tabIndex={0}
                  title={direction === "up" ? "Move up" : "Move down"}
                  aria-label={`Move ${row.label} ${direction}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    moveField(row.id, direction)
                  }}
                  /*
                   * A KEY HANDLER, which the repo's own a11y guard caught me
                   * omitting: "controls are real buttons to a keyboard"
                   * requires a role, a tab stop AND Enter/Space on every
                   * `role="button"`. The step strip's own ↑/↓ had one and
                   * these did not.
                   */
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.stopPropagation()
                      moveField(row.id, direction)
                    }
                  }}
                  style={{
                    fontSize: 12,
                    color: "var(--txt3)",
                    padding: "2px 5px",
                    cursor: "pointer",
                  }}
                >
                  {direction === "up" ? "↑" : "↓"}
                </span>
              ) : null
            )}
          </button>
        ))}
      </div>

      {/*
        THE PALETTE — one chip per ADDABLE served row, in the server's order.
        Nothing here holds a list of types: when B109 §2's `PROGRAMME` lands on
        `FieldPalette` the chip appears with no change to this file, and until
        then it cannot be pressed, which is what stops a chip the API would
        422 on.
      */}
      {mayWrite ? (
        <>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              margin: "16px 0 7px",
            }}
          >
            {PALETTE_HEADING}
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {addableChips(palette).map((chip) => (
              <button
                key={chip.type}
                type="button"
                onClick={() => {
                  const row = palette.find((r) => r.type === chip.type)

                  if (row === undefined) {
                    return
                  }

                  addField.mutate(
                    { stepId: step.id, body: newFieldPayload(row) },
                    { onError: refused("That field was not added.") }
                  )
                }}
                style={{
                  fontSize: 12,
                  color: "var(--txt2)",
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 9,
                  padding: "6px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                + {chip.label}
              </button>
            ))}
          </div>
        </>
      ) : null}

      <ConfirmDialog
        confirm={confirming}
        returnFocusTo={removeButton}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          /* Read BEFORE the removal, off the order that still has it. */
          const next = selectionAfterRemoval(steps, step.id)
          const removed = step.title

          setConfirming(null)
          remove.mutate(
            { stepId: step.id },
            {
              onSuccess: () => {
                toast.success(removedStepToast(removed))

                if (next !== null) {
                  onSelect(next)
                }
              },
              onError: refused("That step was not removed."),
            }
          )
        }}
      />
    </div>
  )
}
