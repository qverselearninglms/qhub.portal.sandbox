"use client"

import type { ReactNode } from "react"

import {
  type Answer,
  type RenderableField,
  acceptAttribute,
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
  CHOOSE_PROMPT,
  OPTIONAL_MARK,
  REQUIRED_MARK,
} from "@/modules/registration-form/components/preview-tab"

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
 * `optionLabels` LETS AN OPTION BE CALLED SOMETHING OTHER THAN ITS VALUE,
 * which only the programme question needs: `Registration Form.dc.html:240`
 * maps each option to `{ v: o, label: lb }` and moves the degree to the end,
 * so "B.Sc. Microbiology" is drawn "Microbiology · B.Sc." while the submitted
 * value stays the raw name the server resolves. Absent, every option is
 * called what it is, which is the case for the other twelve types.
 */
import { FileTile } from "./FileTile"

export function FieldRender({
  field,
  answer,
  brand,
  onAnswer,
  optionLabels,
  registryShort,
  invalid,
}: {
  field: RenderableField
  answer: Answer
  brand: string
  onAnswer: (value: Answer) => void
  optionLabels?: Record<string, string> | null
  /**
   * The school's short name, for the file tile's "Only X's registry can open
   * it." Optional: the builder's preview has no school to name and the line is
   * left out there rather than invented.
   */
  registryShort?: string | null
  /** Whether this field is currently showing a refusal, which the tile's
   * border follows. */
  invalid?: boolean
}) {
  const kind = controlKind(field.type)
  const value = typeof answer === "string" ? answer : ""
  const chosen = Array.isArray(answer) ? answer : []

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
      /*
       * THE REAL CONTROL, lifted from the canvas (B204). What stood here was
       * a `<span>` reading "Choose file" with no input behind it, so a file
       * field could not be answered — and every seeded form carries four
       * REQUIRED ones, which made every public registration form
       * unsubmittable for every school.
       */
      return (
        <FileTile
          chosen={answer instanceof File ? answer : null}
          accept={acceptAttribute(field)}
          acceptLine={acceptLine(field)}
          brand={brand}
          registryShort={registryShort ?? null}
          invalid={invalid === true}
          onPick={(file) => onAnswer(file)}
          onClear={() => onAnswer(null)}
        />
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
