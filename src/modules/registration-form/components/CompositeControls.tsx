"use client"

import {
  type ExamReference,
  GRADES,
  addEntryLabel,
  addSittingLabel,
  blankSitting,
  canAddEntry,
  canAddSitting,
  canRemoveEntry,
  entriesOf,
  entryTitle,
  examYears,
  itemNoun,
  resultsTally,
  rowsAfterRemoving,
  showsTally,
  sittingTitle,
  sittingsOf,
  subControl,
  subInputType,
  subjectsOfferedTo,
  tallySaid,
} from "@/modules/registration-form/components/composite-controls"
import type {
  Answer,
  GroupEntry,
  RenderableField,
  ResultsSitting,
} from "@/modules/registration-form/components/field-renderer"
import { todayWat } from "@/lib/datetime"

/**
 * This year on the school's clock, not the reader's.
 *
 * ⚠ `new Date().getFullYear()` IS REFUSED BY THE CONSOLE'S DATE GUARD, and the
 * rule is right on the merits here: an applicant filling the form from London
 * at half past eleven on 31 December would otherwise be offered a year the
 * school has not reached, and told their exam year is in the future when the
 * server checked it against Lagos.
 */
function examYearNow(): number {
  return Number(todayWat().slice(0, 4))
}

/**
 * B209'S TWO COMPOSITE CONTROLS — the exam results grid and the repeating
 * group, as `Registration Form.dc.html:99-134` draws them.
 *
 * ===================================================================
 * EVERY RULE IS IN composite-controls.ts; THIS FILE IS THE MARKUP
 * ===================================================================
 * Which subjects a row still offers, what a card is titled, whether Remove
 * shows, what the tally reads — all of it is pure list arithmetic and all of it
 * is tested without a DOM next door. What is left here is the drawn structure
 * and nothing else, which is also what makes it reviewable against the canvas.
 *
 * ⚠ AN EDIT IS A DEEP COPY, NOT A MUTATION. The canvas writes
 * `JSON.parse(JSON.stringify(sits))` before every change, and that is not
 * incidental: the answer object is held in the page's state, and mutating a
 * row in place would change state React has already rendered without telling
 * it, so a grade would be typed and not appear.
 */

const CARD = {
  border: "1px solid var(--line-strong)",
  borderRadius: 12,
  padding: "12px 14px",
  background: "var(--card)",
} as const

const CARD_TITLE = {
  fontFamily: "'Geist Mono', monospace",
  fontSize: 10.5,
  letterSpacing: ".08em",
  color: "var(--txt3)",
  fontWeight: 600,
} as const

const FIELD_BOX = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "9px 10px",
  fontSize: 13.5,
  color: "var(--txt)",
  minWidth: 0,
} as const

/*
 * ⚠ NO `outline: none` HERE, THOUGH THE CANVAS SETS IT. The portal's own guard
 * refuses an inline outline anywhere in the product, and it is right to: these
 * are selects and inputs an applicant tabs through, and removing the focus ring
 * leaves a keyboard user with no idea which subject row they are editing.
 *
 * This is the one place the port departs from the drawn styles, and it departs
 * towards an existing project-wide ruling rather than a judgement of mine.
 */

const REMOVE_LINK = {
  marginLeft: "auto",
  background: "none",
  border: 0,
  fontSize: 12.5,
  color: "var(--txt3)",
  cursor: "pointer",
  padding: "2px 0",
} as const

const ADD_CARD = {
  alignSelf: "flex-start",
  background: "var(--card)",
  border: "1px dashed var(--line-strong)",
  borderRadius: 10,
  padding: "9px 13px",
  fontSize: 13,
  fontWeight: 500,
  color: "var(--txt2)",
  cursor: "pointer",
} as const

const STACK = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
} as const

/** A `<select>` whose first option is the prompt, as every drawn one is. */
function Choose({
  label,
  value,
  prompt,
  options,
  onPick,
  style,
}: {
  label: string
  value: string
  prompt: string
  options: string[]
  onPick: (value: string) => void
  style?: Record<string, unknown>
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onPick(event.target.value)}
      style={{ ...FIELD_BOX, ...(style ?? {}) }}
    >
      <option value="">{prompt}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  )
}

export function ResultsGrid({
  field,
  answer,
  brand,
  onAnswer,
  reference,
}: {
  field: RenderableField
  answer: Answer
  brand: string
  onAnswer: (value: Answer) => void
  reference: ExamReference | null
}) {
  const sittings = sittingsOf(answer)
  const subjects = reference?.subjects ?? []
  /*
   * ⚠ AN EMPTY LIST FALLS BACK TOO, which `??` alone would not do — it answers
   * for null and undefined, not for `[]`. A served-but-empty strip is exactly
   * what a half-written or older payload carries, and it would leave every
   * grade picker with nothing in it while the grid still drew normally.
   *
   * The subjects next to this deliberately have NO fallback: nine ranked
   * grades are stable, so defaulting them can only help, where a stale copy of
   * thirty-six subjects would offer one the server does not hold.
   */
  const grades = reference?.grades?.length ? reference.grades : GRADES
  const tally = resultsTally(field, sittings)

  /** Every change deep-copies first — see the note at the top of this file. */
  const edit = (change: (draft: ResultsSitting[]) => void): void => {
    const draft = JSON.parse(JSON.stringify(sittings)) as ResultsSitting[]

    change(draft)
    onAnswer(draft)
  }

  return (
    <div style={STACK}>
      {sittings.map((sitting, index) => (
        <div key={index} style={CARD}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={CARD_TITLE}>
              {sittingTitle(field, index, sittings.length)}
            </div>
            {sittings.length > 1 ? (
              <button
                type="button"
                onClick={() => edit((draft) => void draft.splice(index, 1))}
                style={REMOVE_LINK}
              >
                Remove sitting
              </button>
            ) : null}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "minmax(0,1.5fr) minmax(0,.8fr) minmax(0,1.2fr)",
              gap: 8,
              marginTop: 8,
            }}
          >
            <Choose
              label="Exam"
              prompt="Exam…"
              value={sitting.exam}
              options={field.exams ?? []}
              onPick={(exam) =>
                edit((draft) => void (draft[index].exam = exam))
              }
            />
            <Choose
              label="Exam year"
              prompt="Year…"
              value={sitting.year}
              options={examYears(examYearNow())}
              onPick={(year) =>
                edit((draft) => void (draft[index].year = year))
              }
            />
            {/*
             * THE EXAM NUMBER IS UPPER-CASED AS IT IS TYPED, which the canvas
             * does with `e.target.value.toUpperCase()`. Exam numbers are
             * printed in capitals on the slip, and an officer matching a
             * candidate by eye is comparing against that.
             */}
            <input
              aria-label="Exam number"
              value={sitting.no}
              placeholder="Exam number"
              onChange={(event) =>
                edit(
                  (draft) =>
                    void (draft[index].no = event.target.value.toUpperCase())
                )
              }
              style={{
                ...FIELD_BOX,
                fontFamily: "'Geist Mono', monospace",
                letterSpacing: ".03em",
              }}
            />
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              marginTop: 10,
            }}
          >
            {sitting.rows.map((row, rowIndex) => (
              <div
                key={rowIndex}
                style={{ display: "flex", gap: 8, alignItems: "center" }}
              >
                <Choose
                  label="Subject"
                  prompt="Subject…"
                  value={row.s}
                  options={subjectsOfferedTo(subjects, sitting, rowIndex)}
                  onPick={(subject) =>
                    edit(
                      (draft) => void (draft[index].rows[rowIndex].s = subject)
                    )
                  }
                  style={{ flex: 1 }}
                />
                <Choose
                  label="Grade"
                  prompt="Grade"
                  value={row.g}
                  options={grades}
                  onPick={(grade) =>
                    edit(
                      (draft) => void (draft[index].rows[rowIndex].g = grade)
                    )
                  }
                  style={{
                    width: 92,
                    flex: "0 0 92px",
                    fontFamily: "'Geist Mono', monospace",
                  }}
                />
                <button
                  type="button"
                  aria-label={`Remove ${row.s === "" ? "this subject" : row.s}`}
                  onClick={() =>
                    edit(
                      (draft) =>
                        void (draft[index].rows = rowsAfterRemoving(
                          draft[index],
                          rowIndex
                        ))
                    )
                  }
                  style={{
                    flex: "0 0 30px",
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    border: "1px solid var(--line-strong)",
                    background: "var(--card)",
                    color: "var(--txt3)",
                    cursor: "pointer",
                    fontSize: 15,
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              edit((draft) => void draft[index].rows.push({ s: "", g: "" }))
            }
            style={{
              marginTop: 8,
              background: "none",
              border: 0,
              padding: "4px 0",
              fontSize: 13,
              fontWeight: 500,
              color: brand,
              cursor: "pointer",
            }}
          >
            + Add a subject
          </button>
        </div>
      ))}

      {canAddSitting(field, sittings.length) ? (
        <button
          type="button"
          onClick={() => edit((draft) => void draft.push(blankSitting()))}
          style={ADD_CARD}
        >
          {addSittingLabel(sittings.length)}
        </button>
      ) : null}

      {/*
       * `role="status"` because the line changes as grades are entered and is
       * the only feedback that the credit rule is being met — a screen reader
       * user typing grades would otherwise have no way to know.
       */}
      {showsTally(field, sittings, tally) ? (
        <div
          role="status"
          style={{
            fontSize: 12,
            color: tally.ok ? "var(--good)" : "var(--txt3)",
          }}
        >
          {tallySaid(field, tally)}
        </div>
      ) : null}
    </div>
  )
}

export function RepeatingGroup({
  field,
  answer,
  onAnswer,
}: {
  field: RenderableField
  answer: Answer
  onAnswer: (value: Answer) => void
}) {
  const entries = entriesOf(field, answer)
  const noun = itemNoun(field)

  const edit = (change: (draft: GroupEntry[]) => void): void => {
    const draft = JSON.parse(JSON.stringify(entries)) as GroupEntry[]

    change(draft)
    onAnswer(draft)
  }

  return (
    <div style={STACK}>
      {entries.map((entry, index) => (
        <div key={index} style={CARD}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={CARD_TITLE}>
              {entryTitle(field, index, entries.length)}
            </div>
            {canRemoveEntry(field, entries.length) ? (
              <button
                type="button"
                aria-label={`Remove ${noun.toLowerCase()} ${index + 1}`}
                onClick={() => edit((draft) => void draft.splice(index, 1))}
                style={REMOVE_LINK}
              >
                Remove
              </button>
            ) : null}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 10,
              marginTop: 8,
            }}
          >
            {(field.subFields ?? []).map((subField) => {
              const held = entry[String(subField.id)] ?? ""
              const control = subControl(subField.type)

              const write = (next: string): void =>
                edit((draft) => void (draft[index][String(subField.id)] = next))

              return (
                <div key={subField.id} style={{ minWidth: 0 }}>
                  <div
                    style={{ fontSize: 12.5, fontWeight: 500, marginBottom: 5 }}
                  >
                    {subField.label}
                    {/*
                     * THE OPTIONAL MARK IS ON THE SUB-QUESTION, not the group.
                     * A group can be required while a question inside it is
                     * not, and the applicant is reading the question.
                     */}
                    {subField.required ? null : (
                      <span
                        style={{
                          fontSize: 11.5,
                          color: "var(--txt4)",
                          fontWeight: 400,
                        }}
                      >
                        {" · optional"}
                      </span>
                    )}
                  </div>

                  {control === "select" ? (
                    <Choose
                      label={subField.label}
                      prompt="Choose…"
                      value={held}
                      options={subField.options ?? []}
                      onPick={write}
                      style={{ width: "100%" }}
                    />
                  ) : (
                    <input
                      aria-label={subField.label}
                      type={
                        control === "date"
                          ? "date"
                          : subInputType(subField.type)
                      }
                      value={held}
                      placeholder={subField.placeholder ?? ""}
                      onChange={(event) => write(event.target.value)}
                      style={{
                        ...FIELD_BOX,
                        width: "100%",
                        boxSizing: "border-box",
                      }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}

      {canAddEntry(field, entries.length) ? (
        <button
          type="button"
          onClick={() => edit((draft) => void draft.push({}))}
          style={ADD_CARD}
        >
          {addEntryLabel(field)}
        </button>
      ) : null}
    </div>
  )
}
