"use client"

import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import {
  ADD_OPTION_LABEL,
  KEEP_ONE_FILE_TYPE,
  PINNED_OPTIONS_NOTE,
  acceptChips,
  boundToSend,
  boundToShow,
  megabyteChips,
  newOptionLabel,
  numberBoundToSend,
  optionsMode,
  optionsToSend,
  toggledAccept,
} from "@/modules/registration-form/components/field-attributes"
import {
  HELP_PLACEHOLDER,
  INSPECTOR_EMPTY,
  LOCKED_BADGE,
  helpBoxLabel,
  inspectorHeading,
  lockedNote,
  questionBoxLabel,
  requiredToggle,
  showsPlaceholder,
} from "@/modules/registration-form/components/field-inspector"
import { useUpdateField } from "@/modules/registration-form/hooks/use-registration-form"
import type {
  RegistrationField,
  RegistrationPaletteRow,
} from "@/modules/registration-form/types"

const LABEL = {
  fontSize: 12,
  color: "var(--txt3)",
  margin: "12px 0 6px",
} as const

const BOX = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "9px 11px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
} as const

const MONO = { fontFamily: "var(--font-geist-mono), monospace" } as const

const CHIP = (on: boolean) =>
  ({
    fontSize: 12,
    fontWeight: on ? 600 : 500,
    color: on ? "var(--txt)" : "var(--txt2)",
    background: on ? "var(--accent-soft)" : "var(--panel)",
    border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
    padding: "5px 10px",
    borderRadius: 8,
    cursor: "pointer",
    fontFamily: "inherit",
  }) as const

/**
 * THE FIELD INSPECTOR — the Build tab's third column.
 *
 * EVERY CONTROL IS GATED ON A SERVED FLAG, never on a type name: the write
 * consults those same flags, and `options` and `placeholder` are refused
 * outright on a type that does not take them.
 *
 * TEXT COMMITS ON BLUR. The canvas writes to localStorage on change, which a
 * PATCH per keystroke is not — and committing a half-cleared options box
 * would delete the row mid-edit.
 *
 * THE CONDITIONAL SECTION IS NOT HERE. It is the last part of 2c, and the one
 * refusal a registrar can reach through ordinary use rather than be prevented
 * from.
 */
export function FieldInspector({
  field,
  palette,
  mayWrite,
}: {
  field: RegistrationField | undefined
  palette: RegistrationPaletteRow[]
  mayWrite: boolean
}) {
  const update = useUpdateField()

  if (field === undefined) {
    return (
      <div
        style={{
          fontSize: 13,
          color: "var(--txt3)",
          padding: "20px 0",
          textAlign: "center",
          lineHeight: 1.6,
        }}
      >
        {INSPECTOR_EMPTY}
      </div>
    )
  }

  return (
    <Panel
      /*
       * KEYED BY FIELD ID so the draft boxes reset when another field is
       * chosen, rather than being synced in an effect — which eslint refuses
       * and which would clobber in-flight typing when a read lands.
       */
      key={field.id}
      field={field}
      palette={palette}
      mayWrite={mayWrite}
      save={update}
    />
  )
}

function Panel({
  field,
  palette,
  mayWrite,
  save,
}: {
  field: RegistrationField
  palette: RegistrationPaletteRow[]
  mayWrite: boolean
  save: ReturnType<typeof useUpdateField>
}) {
  const row = palette.find((p) => p.type === field.type)

  const [label, setLabel] = useState(field.label)
  const [help, setHelp] = useState(field.help ?? "")
  const [placeholder, setPlaceholder] = useState(field.placeholder ?? "")
  const [options, setOptions] = useState<string[]>(field.options ?? [])
  const [minLength, setMinLength] = useState(boundToShow(field.minLength))
  const [maxLength, setMaxLength] = useState(boundToShow(field.maxLength))
  const [min, setMin] = useState(field.min ?? "")
  const [max, setMax] = useState(field.max ?? "")

  const commit = (patch: Record<string, unknown>) =>
    save.mutate(
      { fieldId: field.id, patch },
      {
        onError: (error: unknown) =>
          /*
           * THE DESCRIPTION IS THE FALLBACK. This module's refusals carry a
           * code and operands and no `message`, so there are no server words
           * to show — the sentences are the open Design request.
           */
          toast.error("That field was not saved.", {
            description: envelopeMessage(error, "Nothing was changed."),
          }),
      }
    )

  const note = lockedNote(field)
  const helpLabel = helpBoxLabel(field)
  const required = requiredToggle(field, row)
  const mode = optionsMode(field, row)

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          {inspectorHeading(field)}
        </div>

        {field.locked === null ? null : (
          <span
            style={{
              ...MONO,
              fontSize: 9,
              letterSpacing: ".06em",
              padding: "2px 7px",
              borderRadius: 999,
              color: "var(--warn)",
              background: "var(--warn-bg)",
            }}
          >
            {LOCKED_BADGE}
          </span>
        )}
      </div>

      {note === null ? null : (
        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt3)",
            marginTop: 4,
            lineHeight: 1.5,
          }}
        >
          {note}
        </div>
      )}

      <div style={{ ...LABEL, margin: "14px 0 6px" }}>
        {questionBoxLabel(field)}
      </div>
      <textarea
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        onBlur={() => label !== field.label && commit({ label })}
        disabled={!mayWrite}
        rows={2}
        aria-label={questionBoxLabel(field)}
        style={{ ...BOX, resize: "vertical" }}
      />

      {helpLabel === null ? null : (
        <>
          <div style={LABEL}>{helpLabel}</div>
          <textarea
            value={help}
            onChange={(event) => setHelp(event.target.value)}
            onBlur={() =>
              help !== (field.help ?? "") &&
              /* Empty clears it; "" would store a blank where null means none. */
              commit({ help: help.trim() === "" ? null : help })
            }
            disabled={!mayWrite}
            rows={2}
            placeholder={HELP_PLACEHOLDER}
            aria-label={helpLabel}
            style={{ ...BOX, fontSize: 12.5, resize: "vertical" }}
          />
        </>
      )}

      {showsPlaceholder(row) ? (
        <>
          <div style={LABEL}>Placeholder</div>
          <input
            value={placeholder}
            onChange={(event) => setPlaceholder(event.target.value)}
            onBlur={() =>
              placeholder !== (field.placeholder ?? "") &&
              commit({
                placeholder: placeholder.trim() === "" ? null : placeholder,
              })
            }
            disabled={!mayWrite}
            aria-label="Placeholder"
            style={{ ...BOX, fontSize: 12.5, padding: "8px 11px" }}
          />
        </>
      ) : null}

      {required.shown ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 14,
          }}
        >
          <button
            type="button"
            role="switch"
            aria-checked={required.on}
            aria-label="Required"
            disabled={!mayWrite || !required.enabled}
            onClick={() => commit({ required: !field.required })}
            style={{
              position: "relative",
              width: 34,
              height: 18,
              flex: "0 0 34px",
              borderRadius: 999,
              background: required.on ? "var(--accent)" : "var(--line-strong)",
              /* A locked field's toggle is drawn, on and dimmed — not hidden. */
              opacity: required.enabled ? 1 : 0.5,
              cursor: required.enabled ? "pointer" : "default",
              border: "none",
              padding: 0,
            }}
          >
            <span
              style={{
                position: "absolute",
                top: 2,
                left: required.on ? 18 : 2,
                width: 14,
                height: 14,
                borderRadius: 999,
                background: "#fff",
                boxShadow: "0 1px 3px rgba(8,12,18,.3)",
              }}
            />
          </button>
          <span style={{ fontSize: 13 }}>Required</span>
        </div>
      ) : null}

      {mode === "none" ? null : (
        <>
          <div style={{ ...LABEL, margin: "16px 0 6px" }}>Options</div>

          {mode === "pinned" ? (
            <>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                {(field.options ?? []).map((option) => (
                  <span
                    key={option}
                    style={{
                      fontSize: 12,
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 8,
                      padding: "4px 9px",
                    }}
                  >
                    {option}
                  </span>
                ))}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 6,
                  lineHeight: 1.5,
                }}
              >
                {PINNED_OPTIONS_NOTE}
              </div>
            </>
          ) : (
            <>
              {options.map((option, index) => (
                <div
                  key={index}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <input
                    value={option}
                    onChange={(event) =>
                      setOptions(
                        options.map((o, i) =>
                          i === index ? event.target.value : o
                        )
                      )
                    }
                    onBlur={() => commit({ options: optionsToSend(options) })}
                    disabled={!mayWrite}
                    aria-label={`Option ${index + 1}`}
                    style={{
                      ...BOX,
                      flex: 1,
                      fontSize: 12.5,
                      padding: "7px 10px",
                    }}
                  />
                  {mayWrite ? (
                    <button
                      type="button"
                      title="Remove option"
                      aria-label={`Remove option ${index + 1}`}
                      onClick={() => {
                        const left = options.filter((_, i) => i !== index)

                        setOptions(left)
                        commit({ options: optionsToSend(left) })
                      }}
                      style={{
                        color: "var(--txt4)",
                        cursor: "pointer",
                        padding: "2px 6px",
                        background: "none",
                        border: "none",
                        fontFamily: "inherit",
                      }}
                    >
                      ✕
                    </button>
                  ) : null}
                </div>
              ))}

              {mayWrite ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = [...options, newOptionLabel(options)]

                    setOptions(next)
                    commit({ options: optionsToSend(next) })
                  }}
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: "var(--accent)",
                    cursor: "pointer",
                    background: "none",
                    border: "none",
                    padding: 0,
                    fontFamily: "inherit",
                  }}
                >
                  {ADD_OPTION_LABEL}
                </button>
              ) : null}
            </>
          )}
        </>
      )}

      {(row?.takesLengthBounds ?? false) ? (
        <BoundsRow
          unit="characters"
          minValue={minLength}
          maxValue={maxLength}
          onMin={setMinLength}
          onMax={setMaxLength}
          disabled={!mayWrite}
          commitMin={() => commit({ minLength: boundToSend(minLength) })}
          commitMax={() => commit({ maxLength: boundToSend(maxLength) })}
        />
      ) : null}

      {(row?.takesNumberBounds ?? false) ? (
        <BoundsRow
          unit=""
          minValue={min}
          maxValue={max}
          onMin={setMin}
          onMax={setMax}
          disabled={!mayWrite}
          commitMin={() => commit({ min: numberBoundToSend(min) })}
          commitMax={() => commit({ max: numberBoundToSend(max) })}
        />
      ) : null}

      {(row?.takesFileRules ?? false) ? (
        <>
          <div style={{ ...LABEL, margin: "14px 0 6px" }}>Accepted files</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {acceptChips(field.accept).map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={!mayWrite}
                aria-pressed={chip.on}
                onClick={() => {
                  const next = toggledAccept(field.accept, chip.label)

                  /*
                   * THE LAST TYPE CANNOT BE REMOVED — `accept` is
                   * `array|min:1`, and this is the canvas's own refusal, one
                   * of only three the whole builder draws.
                   */
                  if (next === null) {
                    toast.error(KEEP_ONE_FILE_TYPE)

                    return
                  }

                  commit({ accept: next })
                }}
                style={CHIP(chip.on)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div style={LABEL}>Largest file</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {megabyteChips(field.maxMB).map((chip, index) => (
              <button
                key={chip.label}
                type="button"
                disabled={!mayWrite}
                aria-pressed={chip.on}
                onClick={() => commit({ maxMB: [1, 2, 5, 10][index] })}
                style={CHIP(chip.on)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

/** The min/to/max row, shared by the length and number pairs as the canvas does. */
function BoundsRow({
  unit,
  minValue,
  maxValue,
  onMin,
  onMax,
  disabled,
  commitMin,
  commitMax,
}: {
  unit: string
  minValue: string
  maxValue: string
  onMin: (value: string) => void
  onMax: (value: string) => void
  disabled: boolean
  commitMin: () => void
  commitMax: () => void
}) {
  const box = {
    width: 58,
    background: "var(--panel)",
    border: "1px solid var(--line-strong)",
    borderRadius: 8,
    padding: "6px 8px",
    ...MONO,
    fontSize: 12,
    color: "var(--txt)",
  } as const

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginTop: 14,
        fontSize: 12.5,
        flexWrap: "wrap",
      }}
    >
      <span style={{ color: "var(--txt3)" }}>Length</span>
      <input
        value={minValue}
        onChange={(event) => onMin(event.target.value)}
        onBlur={commitMin}
        disabled={disabled}
        placeholder="min"
        aria-label="Minimum"
        style={box}
      />
      <span style={{ color: "var(--txt4)" }}>to</span>
      <input
        value={maxValue}
        onChange={(event) => onMax(event.target.value)}
        onBlur={commitMax}
        disabled={disabled}
        placeholder="max"
        aria-label="Maximum"
        style={box}
      />
      {unit === "" ? null : (
        <span style={{ color: "var(--txt4)" }}>{unit}</span>
      )}
    </div>
  )
}
