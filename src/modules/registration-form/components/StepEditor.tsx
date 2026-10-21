"use client"

import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import {
  PALETTE_HEADING,
  addableChips,
  newFieldPayload,
} from "@/modules/registration-form/components/field-palette"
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
  onSelect,
  mayWrite,
}: {
  step: RegistrationStep & { id: number }
  steps: RegistrationStep[]
  /** The served palette rows — the chip row is drawn from these. */
  palette: RegistrationPaletteRow[]
  onSelect: (id: number | "review") => void
  mayWrite: boolean
}) {
  const update = useUpdateStep()
  const remove = useRemoveStep()
  const addField = useAddField()

  const [title, setTitle] = useState(step.title)
  const [description, setDescription] = useState(step.description ?? "")

  const refused = (said: string) => (error: unknown) =>
    toast.error(said, {
      description: envelopeMessage(error, "Nothing was changed."),
    })

  const commit = (patch: { title?: string; description?: string | null }) => {
    update.mutate(
      { stepId: step.id, patch },
      { onError: refused("That step was not saved.") }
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
            onClick={() => {
              /* Read BEFORE the removal, off the order that still has it. */
              const next = selectionAfterRemoval(steps, step.id)
              const removed = step.title

              remove.mutate(
                { stepId: step.id },
                {
                  onSuccess: () => {
                    /*
                     * NO UNDO. The canvas offers one and restores a whole-draft
                     * localStorage snapshot; the DELETE here is a hard row
                     * delete cascading to the step's fields, and replaying it
                     * would mint new field ids and orphan every conditional
                     * pointing at them. A button that cannot work is worse
                     * than none.
                     */
                    toast.success(removedStepToast(removed))

                    if (next !== null) {
                      onSelect(next)
                    }
                  },
                  onError: refused("That step was not removed."),
                }
              )
            }}
            style={{
              fontSize: 12,
              color: "var(--neg)",
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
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
    </div>
  )
}
