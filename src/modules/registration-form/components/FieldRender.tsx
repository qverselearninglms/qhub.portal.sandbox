"use client"

import type { CSSProperties, ReactNode } from "react"

import {
  type Answer,
  type RenderableField,
  acceptLine,
  controlKind,
  inputType,
  renderOptions,
  showsHelp,
  showsLabel,
  showsOptional,
  showsRequired,
} from "@/modules/registration-form/components/field-renderer"
import {
  RepeatingGroup,
  ResultsGrid,
} from "@/modules/registration-form/components/CompositeControls"
import type { ExamReference } from "@/modules/registration-form/components/composite-controls"
import {
  CHOOSE_FILE,
  CHOOSE_PROMPT,
  OPTIONAL_MARK,
  REMOVE_FILE,
  REQUIRED_MARK,
} from "@/modules/registration-form/components/preview-tab"
// The upload's drawn copy and checks live beside the student form, which is
// the only surface that performs one; this component reads the labels so both
// surfaces spell them the same way.
import {
  FILE_SCANNING,
  type FileMeta,
  REPLACE_FILE,
  fileMetaLine,
  registryOnlyLine,
} from "@/modules/registration-form/public/file-upload"

/**
 * What the student's page lends the file field so it can actually upload.
 *
 * Absent on the builder's preview, where there is nothing to upload into.
 */
export type FileUploadHandlers = {
  /** A file the student chose. Checking and storing it is the page's job. */
  onFile: (file: File) => void
  /** Take the file off the answer. */
  onClear: () => void
  /** Whether this field's file is still being checked. */
  scanning: boolean
  /** Size and time, absent for a file restored from saved progress. */
  meta: FileMeta | null
  /** The school's short name, for the line saying who can open the file. */
  short: string
}

const CONTROL = {
  width: "100%",
  background: "#fff",
  border: "1px solid var(--line-strong)",
  borderRadius: 11,
  padding: "11px 13px",
  fontSize: 13.5,
  color: "var(--txt)",
  fontFamily: "inherit",
} as const

/**
 * ONE FIELD, AS A STUDENT SEES IT — the drawn control for each of the
 * thirteen types the form renders.
 *
 * THE SAME COMPONENT WILL SERVE THE STUDENT FORM (S9B.4). It takes a field in
 * the PUBLIC shape and an answer, and reports changes through `onAnswer` —
 * nothing in it knows whether it is inside the builder's preview or the
 * student's page. Validation, the error line and the submit are the page's,
 * not the field's.
 *
 * `brand` IS THE FORM'S COLOUR, used for the chosen radio and the ticked box,
 * which is how the drawn form carries the school's colour into the controls.
 *
 * `upload` IS WHAT TELLS THE TWO SURFACES APART, and the file field is the one
 * type where they genuinely differ. The canvas draws a static "Choose file"
 * chip in the BUILDER, because a registrar arranging questions uploads
 * nothing, and a working input with Replace, Remove, a scanning state and a
 * preview tile in the RENDERER (`Registration Form.dc.html:95-96`). This
 * component serves both, so without handlers it draws the builder's chip and
 * with them the renderer's upload (B209 §4 ask 5).
 *
 * Until those handlers existed the chip was what APPLICANTS got — an
 * unanswerable question on four required fields seeded into every school's
 * form. See `public/file-upload.ts` for what that cost.
 *
 * `optionLabels` LETS AN OPTION BE CALLED SOMETHING OTHER THAN ITS VALUE,
 * which only the programme question needs: `Registration Form.dc.html:240`
 * maps each option to `{ v: o, label: lb }` and moves the degree to the end,
 * so "B.Sc. Microbiology" is drawn "Microbiology · B.Sc." while the submitted
 * value stays the raw name the server resolves. Absent, every option is
 * called what it is, which is the case for the other twelve types.
 */
export function FieldRender({
  field,
  answer,
  brand,
  onAnswer,
  optionLabels,
  upload,
  examReference,
}: {
  field: RenderableField
  answer: Answer
  brand: string
  onAnswer: (value: Answer) => void
  optionLabels?: Record<string, string> | null
  upload?: FileUploadHandlers | null
  /**
   * The subject and grade lists a results grid is drawn from, as the payload
   * sends them under `examReference`. Absent for every form that has no grid.
   */
  examReference?: ExamReference | null
}) {
  const kind = controlKind(field.type)
  const value = typeof answer === "string" ? answer : ""
  /*
   * THE TICKED OPTIONS, which is a list of STRINGS. B209's group and grid
   * answer with lists too, but of objects; narrowing here keeps `chosen`
   * meaning what the checkbox list needs it to mean rather than widening every
   * use of it.
   */
  const chosen = Array.isArray(answer)
    ? answer.filter((entry): entry is string => typeof entry === "string")
    : []

  /* A text block is its own card and carries no label above it. */
  if (kind === "note") {
    return (
      <div
        style={{
          background: "var(--panel)",
          borderRadius: 12,
          padding: "12px 14px",
        }}
      >
        <div style={{ fontSize: 13.5, fontWeight: 500 }}>{field.label}</div>
        {(field.help ?? "") === "" ? null : (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              marginTop: 4,
              lineHeight: 1.6,
            }}
          >
            {field.help}
          </div>
        )}
      </div>
    )
  }

  const control = (): ReactNode => {
    if (kind === "text") {
      return (
        <input
          type={inputType(field.type)}
          value={value}
          placeholder={field.placeholder ?? ""}
          onChange={(event) => onAnswer(event.target.value)}
          aria-label={field.label}
          style={CONTROL}
        />
      )
    }

    if (kind === "textarea") {
      return (
        <textarea
          value={value}
          rows={3}
          placeholder={field.placeholder ?? ""}
          onChange={(event) => onAnswer(event.target.value)}
          aria-label={field.label}
          style={{ ...CONTROL, resize: "vertical" }}
        />
      )
    }

    if (kind === "date") {
      return (
        <input
          type="date"
          value={value}
          onChange={(event) => onAnswer(event.target.value)}
          aria-label={field.label}
          style={CONTROL}
        />
      )
    }

    if (kind === "select") {
      return (
        <select
          value={value}
          onChange={(event) => onAnswer(event.target.value)}
          aria-label={field.label}
          style={CONTROL}
        >
          <option value="">{CHOOSE_PROMPT}</option>
          {renderOptions(field).map((option) => (
            <option key={option} value={option}>
              {optionLabels?.[option] ?? option}
            </option>
          ))}
        </select>
      )
    }

    if (kind === "radio") {
      return (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {renderOptions(field).map((option) => {
            const on = value === option

            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onAnswer(option)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: on ? "var(--panel)" : "#fff",
                  border: `1px solid ${on ? brand : "var(--line-strong)"}`,
                  borderRadius: 11,
                  padding: "10px 13px",
                  fontSize: 13.5,
                  color: "var(--txt)",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <span
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    border: `1px solid ${on ? brand : "var(--line-strong)"}`,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: on ? brand : "transparent",
                    }}
                  />
                </span>
                {option}
              </button>
            )
          })}
        </div>
      )
    }

    if (kind === "checks") {
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {renderOptions(field).map((option) => {
            const on = chosen.includes(option)

            return (
              <button
                key={option}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() =>
                  onAnswer(
                    on
                      ? chosen.filter((entry) => entry !== option)
                      : [...chosen, option]
                  )
                }
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: 13.5,
                  color: "var(--txt)",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                }}
              >
                <span
                  style={{
                    width: 18,
                    height: 18,
                    flex: "0 0 18px",
                    borderRadius: 5,
                    border: `1px solid ${on ? brand : "var(--line-strong)"}`,
                    background: on ? brand : "#fff",
                    color: "#fff",
                    fontSize: 12,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {on ? "✓" : ""}
                </span>
                {option}
              </button>
            )
          })}
        </div>
      )
    }

    if (kind === "file") {
      const rules = acceptLine(field)

      /* The builder's preview: a registrar arranging questions uploads
         nothing, so the chip is drawn and no input sits behind it. */
      if (!upload) {
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 13px",
                background: "#fff",
              }}
            >
              {CHOOSE_FILE}
            </span>
            {rules === null ? null : (
              <span style={{ fontSize: 12, color: "var(--txt3)" }}>
                {rules}
              </span>
            )}
          </div>
        )
      }

      /* The renderer's working upload, as drawn at Registration Form.dc.html
         :95-96. The input is hidden inside its label on both buttons, which is
         how the drawn form gets a styled control without a bare file input. */
      const chooser = (label: string, drawn: CSSProperties) => (
        <label style={{ cursor: "pointer", ...drawn }}>
          {label}
          <input
            type="file"
            aria-label={`${label} — ${field.label}`}
            onChange={(event) => {
              const file = event.target.files?.[0]
              /* Cleared so choosing the same file twice fires onChange again:
                 after a refusal the student's obvious next move is to retry
                 the file they just picked. */
              event.target.value = ""
              if (file) upload.onFile(file)
            }}
            style={{ display: "none" }}
          />
        </label>
      )

      if (value === "") {
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            {chooser(CHOOSE_FILE, {
              fontSize: 13,
              fontWeight: 500,
              color: "#fff",
              background: brand,
              borderRadius: 10,
              padding: "9px 14px",
            })}
            {rules === null ? null : (
              <span style={{ fontSize: 12, color: "var(--txt3)" }}>
                {rules}
              </span>
            )}
          </div>
        )
      }

      return (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {value}
            </div>
            {upload.scanning ? (
              <div
                role="status"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12,
                  color: "var(--txt2)",
                  marginTop: 2,
                }}
              >
                <span
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: 99,
                    border: "2px solid var(--line-strong)",
                    borderTopColor: brand,
                  }}
                />
                {FILE_SCANNING}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
                ✓ {fileMetaLine(upload.meta)}
              </div>
            )}
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}>
              {registryOnlyLine(upload.short)}
            </div>
          </div>
          {chooser(REPLACE_FILE, {
            fontSize: 12.5,
            color: "var(--txt2)",
            border: "1px solid var(--line-strong)",
            borderRadius: 9,
            padding: "7px 11px",
            whiteSpace: "nowrap",
          })}
          <span
            role="button"
            tabIndex={0}
            aria-label={`${REMOVE_FILE} — ${field.label}`}
            onClick={upload.onClear}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault()
                upload.onClear()
              }
            }}
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              cursor: "pointer",
            }}
          >
            {REMOVE_FILE}
          </span>
        </div>
      )
    }

    if (kind === "consent") {
      const ticked = answer === true

      return (
        <button
          type="button"
          role="checkbox"
          aria-checked={ticked}
          aria-label={field.label}
          onClick={() => onAnswer(!ticked)}
          style={{
            display: "flex",
            gap: 11,
            alignItems: "flex-start",
            background: "none",
            border: "none",
            padding: 0,
            textAlign: "left",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          <span
            style={{
              width: 18,
              height: 18,
              flex: "0 0 18px",
              marginTop: 2,
              borderRadius: 5,
              border: `1px solid ${ticked ? brand : "var(--line-strong)"}`,
              background: ticked ? brand : "#fff",
              color: "#fff",
              fontSize: 12,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {ticked ? "✓" : ""}
          </span>
          <span style={{ fontSize: 13, lineHeight: 1.55, color: "var(--txt)" }}>
            {field.label}
          </span>
        </button>
      )
    }

    if (kind === "results") {
      return (
        <ResultsGrid
          field={field}
          answer={answer}
          brand={brand}
          onAnswer={onAnswer}
          reference={examReference ?? null}
        />
      )
    }

    if (kind === "group") {
      return (
        <RepeatingGroup field={field} answer={answer} onAnswer={onAnswer} />
      )
    }

    /*
     * THE FOURTEENTH TYPE. The programme picker's scaffolding is net-new
     * across the stack and deferred, so there is no control to draw and no
     * drawn sentence for its absence. The field's own label is shown so the
     * registrar can see WHICH field is not previewable, and nothing is
     * invented beyond that.
     */
    return null
  }

  return (
    <div>
      {showsLabel(field.type) ? (
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 6,
            marginBottom: 7,
          }}
        >
          <label style={{ fontSize: 13.5, fontWeight: 500 }}>
            {field.label}
          </label>
          {showsRequired(field) ? (
            <span style={{ color: "var(--neg)", fontSize: 13.5 }}>
              {REQUIRED_MARK}
            </span>
          ) : null}
          {showsOptional(field) ? (
            <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
              {OPTIONAL_MARK}
            </span>
          ) : null}
        </div>
      ) : null}

      {control()}

      {showsHelp(field) ? (
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {field.help}
        </div>
      ) : null}
    </div>
  )
}
