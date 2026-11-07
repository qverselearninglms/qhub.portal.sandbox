"use client"

import { useState } from "react"

import {
  CHOOSE_PLACEHOLDER,
  COMPLETE_ENROLMENT_HEADING,
  COMPLETE_ENROLMENT_NOTE,
  CREATE_STUDENT_RECORD,
  GENDER_OPTIONS,
  NO_CHOICES,
  PICK_LABELS,
  afterProgrammeChange,
  unavailableProgrammeNote,
  levelNeeded,
  levelOptions,
  missingPicks,
  picksMissingSentence,
} from "./complete-enrolment"
import type { PickChoices } from "./complete-enrolment"
import type { SubmissionDetail } from "./submissions"

/**
 * B155 §2's "Complete enrolment" — canvas
 * `Registration Form Builder.dc.html:404-410`.
 *
 * ===================================================================
 * GEOMETRY IS THE CANVAS'S, TO THE HALF-PIXEL
 * ===================================================================
 * Every number below is read off `:404-410` rather than matched to a
 * neighbour: wrapper `--warn-bg` at radius 14 with `14px 16px` of padding and
 * no border and no shadow; heading 13.5/600 with no explicit colour; note
 * 12/`--txt3`'s sibling `--txt2` at `line-height:1.5`; the grid two columns
 * of `minmax(0,1fr)` at `10px 12px`; each select `--panel` behind a
 * `--line-strong` hairline at radius 9. The dup panel at `:412` repeats the
 * wrapper exactly, which is why these are local constants — A3 reuses them
 * rather than re-reading the canvas.
 *
 * ===================================================================
 * THREE DEPARTURES FROM THE DRAWN MARKUP, ALL FORCED
 * ===================================================================
 * The canvas's button is a `<div onClick>` and its field labels are bare
 * `<div>`s. Both ship as real elements here — a `<button type="button">` and
 * `<label htmlFor>` — because a div is not reachable by keyboard and an
 * unassociated label names nothing to a screen reader. Neither changes a
 * drawn pixel: the button carries the canvas's own padding, radius and
 * weight, and `appearance:none` is NOT set, so the select keeps the platform
 * chevron the canvas's own `<select>` would have.
 *
 * A third is forced in the other direction — the canvas's `outline:none` is
 * NOT lifted. See `SELECT` below.
 *
 * The button also takes a `disabled` state the canvas does not draw (`:409`
 * has no `disabled` and no `opacity`). A drawn panel has no network; a real
 * one can be pressed twice before the first answer lands, and that second
 * press is a second `students` row attempt. `PublishTab:533` is the estate's
 * precedent and it changes the CURSOR rather than the colour, so a disabled
 * press is inert without the panel changing appearance.
 */

const WRAPPER = {
  background: "var(--warn-bg)",
  borderRadius: 14,
  padding: "14px 16px",
  marginTop: 14,
} as const

const HEADING = { fontSize: 13.5, fontWeight: 600 } as const

const NOTE = {
  fontSize: 12,
  color: "var(--txt2)",
  marginTop: 3,
  lineHeight: 1.5,
} as const

const GRID = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0,1fr))",
  gap: "10px 12px",
  marginTop: 12,
} as const

const FIELD_LABEL = {
  fontSize: 12,
  color: "var(--txt3)",
  marginBottom: 5,
  display: "block",
} as const

/**
 * THE CANVAS'S `outline:none` IS THE ONE DRAWN VALUE NOT LIFTED.
 *
 * `:407` sets it on all four selects. It is dropped, and that is not a style
 * preference — an inline `outline` beats a stylesheet by cascade origin, not
 * specificity, so lifting it would give these four controls NO focus state at
 * all while the sheet still claimed one. Bundle 65 ruling #8 is product-wide
 * ("Focus: 2px accent outline, 2px offset"), it postdates this canvas, and
 * `platform-shared/focus-ring.test.ts` enforces a flat zero across both trees
 * with no exception list — it caught this file on the first run.
 *
 * Every other drawn value here is lifted exactly.
 */
const SELECT = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "8px 9px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
} as const

/** §6's sentence, drawn above the grid at `:407`. */
const CLOSED_NOTE = {
  fontSize: 12,
  color: "var(--warn)",
  background: "var(--warn-bg)",
  borderRadius: 8,
  padding: "7px 10px",
  marginTop: 10,
  lineHeight: 1.5,
} as const

const ERROR = {
  fontSize: 12,
  color: "var(--neg)",
  marginTop: 8,
} as const

const BUTTON = {
  display: "inline-block",
  marginTop: 12,
  background: "var(--accent)",
  color: "#fff",
  fontSize: 13,
  fontWeight: 500,
  padding: "9px 15px",
  borderRadius: 10,
  border: "none",
  fontFamily: "inherit",
} as const

export function CompleteEnrolmentPanel({
  detail,
  mayWrite,
  pending,
  onSubmit,
}: {
  detail: SubmissionDetail
  mayWrite: boolean
  pending: boolean
  onSubmit: (
    body: {
      programId: number
      levelId: number | null
      entryMode: string
      modeOfStudy: string
    },
    onRefused: (said: string) => void
  ) => void
}) {
  const [choices, setChoices] = useState<PickChoices>(NO_CHOICES)
  const [said, setSaid] = useState<string | null>(null)

  const picks = detail.picks
  const levels = levelOptions(picks, choices)
  const needsLevel = levelNeeded(picks, choices)

  /*
   * VALIDATED ON PRESS, NOT BY DISABLING THE BUTTON — `:409` carries no
   * `disabled`, and `:669`'s handler computes what is missing when it runs.
   * The difference is not cosmetic: a disabled button tells a registrar
   * nothing about WHICH of four selects it is waiting for, where the drawn
   * sentence names them.
   */
  const press = () => {
    const missing = missingPicks(picks, choices)
    const complaint = picksMissingSentence(missing)

    if (complaint !== null || choices.programmeId === null) {
      setSaid(complaint)

      return
    }

    setSaid(null)
    onSubmit(
      {
        programId: choices.programmeId,
        /* Null where the programme has no ladder, whatever is selected — the
         * server writes null there regardless and a stale id would claim a
         * level the student is not at. */
        levelId: needsLevel ? choices.levelId : null,
        entryMode: choices.entry,
        modeOfStudy: choices.mode,
        /*
         * OMITTED WHERE THE SERVER DID NOT ASK. `genderFrom()` reads a sent
         * pick BEFORE it reads the submission's own answer, so sending an
         * empty string on a registration that resolves fine would not be
         * inert — `is_string('') && trim('') !== ''` is false, so it falls
         * through, but a non-empty stale value would override the answer the
         * student actually gave. Sending the key only when it was asked for
         * keeps that impossible.
         */
        ...(picks.genderNeeded ? { gender: choices.gender } : {}),
      },
      setSaid
    )
  }

  return (
    <div style={WRAPPER}>
      <div style={HEADING}>{COMPLETE_ENROLMENT_HEADING}</div>
      <div style={NOTE}>{COMPLETE_ENROLMENT_NOTE}</div>

      {picks.unavailableProgramme === null ? null : (
        <div style={CLOSED_NOTE}>
          {unavailableProgrammeNote(picks.unavailableProgramme)}
        </div>
      )}

      <div style={GRID}>
        <div>
          <label style={FIELD_LABEL} htmlFor="ce-programme">
            {PICK_LABELS.programme}
          </label>
          <select
            id="ce-programme"
            style={SELECT}
            value={
              choices.programmeId === null ? "" : String(choices.programmeId)
            }
            onChange={(event) =>
              setChoices((was) =>
                afterProgrammeChange(
                  picks,
                  was,
                  event.target.value === "" ? null : Number(event.target.value)
                )
              )
            }
          >
            <option value="">{CHOOSE_PLACEHOLDER}</option>
            {picks.programmes.map((programme) => (
              <option key={programme.id} value={String(programme.id)}>
                {programme.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={FIELD_LABEL} htmlFor="ce-level">
            {PICK_LABELS.level}
          </label>
          <select
            id="ce-level"
            style={SELECT}
            /*
             * DRAWN AND EMPTY RATHER THAN REMOVED for a cohort programme.
             * Its grid cell is one of four the canvas fixes at two columns,
             * so dropping the element would reflow Entry mode into its place;
             * and `levelNeeded()` already stops it being demanded. A select
             * with nothing but "Choose…" in it reads as having no options,
             * which is what a cohort programme offers.
             */
            value={choices.levelId === null ? "" : String(choices.levelId)}
            onChange={(event) =>
              setChoices((was) => ({
                ...was,
                levelId:
                  event.target.value === "" ? null : Number(event.target.value),
              }))
            }
          >
            <option value="">{CHOOSE_PLACEHOLDER}</option>
            {levels.map((level) => (
              <option key={level.id} value={String(level.id)}>
                {level.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={FIELD_LABEL} htmlFor="ce-entry">
            {PICK_LABELS.entry}
          </label>
          <select
            id="ce-entry"
            style={SELECT}
            value={choices.entry}
            onChange={(event) =>
              setChoices((was) => ({ ...was, entry: event.target.value }))
            }
          >
            <option value="">{CHOOSE_PLACEHOLDER}</option>
            {picks.entryModes.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={FIELD_LABEL} htmlFor="ce-mode">
            {PICK_LABELS.mode}
          </label>
          <select
            id="ce-mode"
            style={SELECT}
            value={choices.mode}
            onChange={(event) =>
              setChoices((was) => ({ ...was, mode: event.target.value }))
            }
          >
            <option value="">{CHOOSE_PLACEHOLDER}</option>
            {picks.modesOfStudy.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </div>
        {!picks.genderNeeded ? null : (
          <div>
            <label style={FIELD_LABEL} htmlFor="ce-gender">
              {PICK_LABELS.gender}
            </label>
            <select
              id="ce-gender"
              style={SELECT}
              value={choices.gender}
              onChange={(event) =>
                setChoices((was) => ({ ...was, gender: event.target.value }))
              }
            >
              <option value="">{CHOOSE_PLACEHOLDER}</option>
              {GENDER_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {said === null ? null : <div style={ERROR}>{said}</div>}

      <button
        type="button"
        disabled={!mayWrite || pending}
        onClick={press}
        style={{
          ...BUTTON,
          cursor: mayWrite && !pending ? "pointer" : "default",
        }}
      >
        {CREATE_STUDENT_RECORD}
      </button>
    </div>
  )
}
