"use client"

import type { ReactNode } from "react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/modules/registration-form/components/ConfirmDialog"
import {
  PROGRAMME_APPLICANTS_NOTE,
  PROGRAMME_OPTIONS_NOTE,
  programmeList,
  ADD_REQUIRED_SUBJECT,
  NEW_SUB_QUESTION_LABEL,
  SUB_QUESTION_TYPES,
  canMoveSubUp,
  canRemoveSub,
  subFieldsAfterMovingUp,
  subFieldsAfterTypeChange,
  subQuestionToggleLabel,
  ANOTHER_EXAM_PLACEHOLDER,
  CREDIT_CHOICES,
  KEEP_ONE_EXAM,
  SITTINGS_CHOICES,
  clampCreditsNeeded,
  clampMaxItems,
  clampMinItems,
  creditChipLabel,
  examChips,
  examsAfterToggling,
  groupRuleLine,
  resultsRuleLine,
} from "./field-attributes"
import {
  type Confirm,
  confirmFieldDelete,
} from "@/modules/registration-form/components/confirm-dialog"

import {
  ADD_OPTION_LABEL,
  BOUNDS_UNIT_CHARACTERS,
  BOUNDS_UNIT_VALUE,
  KEEP_ONE_FILE_TYPE,
  PINNED_OPTIONS_NOTE,
  acceptChips,
  boundToSend,
  boundToShow,
  calendarOptionsNote,
  megabyteChips,
  newOptionLabel,
  numberBoundToSend,
  optionsMode,
  optionsToSend,
  showsLengthBounds,
  showsNumberBounds,
  toggledAccept,
} from "@/modules/registration-form/components/field-attributes"
import {
  DELETE_ACCESSIBLE_NAME,
  DELETE_LABEL,
  DUPLICATED_TOAST,
  DUPLICATE_ACCESSIBLE_NAME,
  DUPLICATE_LABEL,
  STEP_PICKER_LABEL,
  canDeleteField,
  copyLabel,
  duplicatedFieldId,
  homeStepId,
  removedFieldToast,
  selectionAfterFieldRemoval,
  showsFieldFooter,
  stepChoices,
} from "@/modules/registration-form/components/field-actions"
import {
  CONDITION_NOTE,
  CONDITION_OPERATORS,
  CONDITION_TOGGLE_LABEL,
  CONDITION_VALUE_PLACEHOLDER,
  CONDITION_VALUE_PROMPT,
  NO_EARLIER_FIELD,
  conditionOffPatch,
  conditionOnPatch,
  conditionOpPatch,
  conditionSectionShown,
  conditionSourcePatch,
  conditionValueControl,
  conditionValuePatch,
  earlierSources,
} from "@/modules/registration-form/components/field-condition"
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
import {
  RANGE_INVERTED,
  rangeInverted,
  refusalSentence,
} from "@/modules/registration-form/components/refusal-copy"
import {
  useDuplicateField,
  useMoveFieldToStep,
  useRemoveField,
  useUpdateField,
} from "@/modules/registration-form/hooks/use-registration-form"
import type {
  RegistrationDraft,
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

/** The condition row's three controls, which the canvas draws alike. */
const SELECT = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "7px 9px",
  fontSize: 12.5,
  color: "var(--txt)",
} as const

/**
 * THE QUESTIONS INSIDE A REPEATING GROUP — `Registration Form Builder.dc.html`
 * lines 607-614.
 *
 * ⚠ EVERY CONTROL WRITES THE WHOLE LIST, which is why there is no per-question
 * route to keep in step with this one: the server's `writeSubFields` takes the
 * array and reconciles it, keeping a row whose `id` is sent so that answers
 * already submitted against it are not orphaned. So a rename keeps the id and
 * an omission deletes the row.
 */
function SubQuestionEditor({
  field,
  mayWrite,
  onWrite,
}: {
  field: RegistrationField
  mayWrite: boolean
  onWrite: (subFields: RegistrationField[]) => void
}) {
  const subFields = field.subFields ?? []

  /*
   * Deep-copied before every edit. These rows are nested objects inside the
   * draft react-query holds, and writing through them would mutate cache a
   * later render still reads.
   */
  const edited = () =>
    JSON.parse(JSON.stringify(subFields)) as RegistrationField[]

  return (
    <>
      {subFields.map((subField, index) => (
        <div
          key={subField.id}
          style={{
            background: "var(--panel)",
            borderRadius: 10,
            padding: "10px 12px",
            marginBottom: 6,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              defaultValue={subField.label}
              disabled={!mayWrite}
              aria-label={`Question ${index + 1}`}
              onBlur={(event) => {
                if (event.target.value === subField.label) {
                  return
                }

                const next = edited()
                next[index].label = event.target.value
                onWrite(next)
              }}
              style={{ ...BOX, flex: 1, minWidth: 0 }}
            />

            {canMoveSubUp(index) ? (
              <button
                type="button"
                disabled={!mayWrite}
                aria-label={`Move ${subField.label || "this question"} up`}
                onClick={() => onWrite(subFieldsAfterMovingUp(edited(), index))}
                style={ICON_BUTTON}
              >
                ↑
              </button>
            ) : null}

            {/*
             * THE LAST QUESTION HAS NO REMOVE BUTTON. A group that asks
             * nothing is the GROUP_ASKS_NOTHING publish block, so the builder
             * keeps the registrar out of that state rather than letting them
             * walk into it and meet a refusal at publish.
             */}
            {canRemoveSub(subFields.length) ? (
              <button
                type="button"
                disabled={!mayWrite}
                aria-label={`Remove ${subField.label || "this question"}`}
                onClick={() =>
                  onWrite(edited().filter((_, at) => at !== index))
                }
                style={ICON_BUTTON}
              >
                ×
              </button>
            ) : null}
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <select
              value={subField.type}
              disabled={!mayWrite}
              aria-label={`What ${subField.label || "this question"} asks for`}
              onChange={(event) =>
                onWrite(
                  subFieldsAfterTypeChange(
                    edited(),
                    index,
                    event.target.value
                  ) as RegistrationField[]
                )
              }
              style={{ ...BOX, flex: 1, minWidth: 0 }}
            >
              {SUB_QUESTION_TYPES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!mayWrite}
              aria-pressed={subField.required}
              onClick={() => {
                const next = edited()
                next[index].required = !next[index].required
                onWrite(next)
              }}
              style={CHIP(subField.required)}
            >
              {subQuestionToggleLabel(subField.required)}
            </button>
          </div>

          {subField.type === "select" ? (
            <input
              defaultValue={(subField.options ?? []).join(", ")}
              disabled={!mayWrite}
              aria-label={`Options for ${subField.label || "this question"}`}
              onBlur={(event) => {
                const next = edited()
                next[index].options = event.target.value
                  .split(",")
                  .map((option) => option.trim())
                  .filter(Boolean)
                onWrite(next)
              }}
              style={{ ...BOX, width: "100%" }}
            />
          ) : null}
        </div>
      ))}

      <button
        type="button"
        disabled={!mayWrite}
        onClick={() => {
          const next = edited()
          next.push({
            id: -(next.length + 1),
            label: NEW_SUB_QUESTION_LABEL,
            type: "text",
            required: false,
          } as RegistrationField)
          onWrite(next)
        }}
        style={{
          background: "none",
          border: 0,
          fontSize: 12,
          fontWeight: 500,
          color: "var(--accent)",
          cursor: "pointer",
          padding: "4px 0",
          textAlign: "left",
        }}
      >
        + Add a question
      </button>
    </>
  )
}

const ICON_BUTTON = {
  background: "none",
  border: 0,
  color: "var(--txt3)",
  cursor: "pointer",
  fontSize: 14,
  lineHeight: 1,
  padding: "4px 6px",
} as const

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
 * THE WHOLE DRAFT IS A PROP, not just the chosen field. Two things need it:
 * the conditional's sources are the fields earlier than this one, which is a
 * fact about every step up to its own; and a refusal's sentence names the
 * field by the question it asks and the school by its short name, neither of
 * which the refusal envelope carries.
 *
 * A REFUSAL IS SHOWN UNDER THE CONTROL THAT WAS CHANGED, and that control
 * goes back to its saved value (B110). A toast would not say WHICH of a
 * dozen boxes the server refused.
 */
export function FieldInspector({
  field,
  draft,
  palette,
  mayWrite,
  onSelectField,
}: {
  field: RegistrationField | undefined
  draft: RegistrationDraft | undefined
  palette: RegistrationPaletteRow[]
  mayWrite: boolean
  /**
   * Where the inspector moves after a write that changes which field should
   * be open: a copy opens on the copy, a delete opens on nothing.
   */
  onSelectField: (id: number | null) => void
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
      draft={draft}
      palette={palette}
      mayWrite={mayWrite}
      save={update}
      onSelectField={onSelectField}
    />
  )
}

function Panel({
  field,
  draft,
  palette,
  mayWrite,
  save,
  onSelectField,
}: {
  field: RegistrationField
  draft: RegistrationDraft | undefined
  palette: RegistrationPaletteRow[]
  mayWrite: boolean
  save: ReturnType<typeof useUpdateField>
  onSelectField: (id: number | null) => void
}) {
  const row = palette.find((p) => p.type === field.type)
  const steps = draft?.steps ?? []
  const duplicate = useDuplicateField()
  const remove = useRemoveField()
  const moveToStep = useMoveFieldToStep()

  const [label, setLabel] = useState(field.label)
  const [help, setHelp] = useState(field.help ?? "")
  const [placeholder, setPlaceholder] = useState(field.placeholder ?? "")
  const [options, setOptions] = useState<string[]>(field.options ?? [])

  /*
   * B209'S DRAFTED BOXES. The chips and the two selects commit on change and
   * hold nothing, for the reason the condition's selects do — a choice from a
   * closed list is complete the moment it is made. These four are typed, so
   * they draft and commit on blur.
   *
   * `examToAdd` is the exception that holds nothing on the server at all: it
   * is the free box's own buffer, cleared the moment its value becomes a chip.
   */
  const [examToAdd, setExamToAdd] = useState("")
  const [creditsNeeded, setCreditsNeeded] = useState(
    String(field.minCredits ?? 0)
  )
  const [itemLabel, setItemLabel] = useState(field.itemLabel ?? "")
  const [minItems, setMinItems] = useState(String(field.minItems ?? 0))
  const [maxItems, setMaxItems] = useState(String(field.maxItems ?? 1))
  const [minLength, setMinLength] = useState(boundToShow(field.minLength))
  const [maxLength, setMaxLength] = useState(boundToShow(field.maxLength))
  const [min, setMin] = useState(field.min ?? "")
  const [max, setMax] = useState(field.max ?? "")
  /*
   * THE CONDITION'S SELECTS COMMIT ON CHANGE and hold no draft state — a
   * choice from a closed list is complete the moment it is made. Only the
   * free-text value is drafted and committed on blur, for the same reason the
   * label is: a PATCH per keystroke would write every half-typed value.
   */
  const [value, setValue] = useState(field.condition?.value ?? "")

  const [refusal, setRefusal] = useState<{ at: string; said: string } | null>(
    null
  )

  /** Set while the delete is being confirmed, null when it is not (B113.1). */
  const [confirming, setConfirming] = useState<Confirm | null>(null)

  /** The control the dialog hands focus back to on close (B113.2 §3). */
  const deleteButton = useRef<HTMLButtonElement | null>(null)

  /**
   * `at` names the control the change came from, so the sentence can be drawn
   * under it; `revert` puts that control's draft back to the saved value.
   *
   * ONLY THE DRAFTED CONTROLS PASS A `revert`. A toggle, a chip and the
   * condition's selects all render straight from `field`, so a refused write
   * leaves them showing the saved state already — there is nothing to put
   * back.
   */
  const commit = (
    patch: Record<string, unknown>,
    at: string,
    revert?: () => void
  ) =>
    save.mutate(
      { fieldId: field.id, patch },
      {
        onSuccess: () => setRefusal(null),
        onError: (error: unknown) => {
          setRefusal({ at, said: refusalSentence(error, draft) })
          revert?.()
        },
      }
    )

  /*
    WHAT THE CALENDAR PANEL SAYS — B223 §4.

    BOTH READ FROM THE DRAFT the inspector already holds, so the panel needs
    no new prop and no fetch. `semesters` is served only when a field on the
    form is fed by the calendar, which is exactly when this panel is drawn —
    and an empty calendar falls back to the canvas's own pair inside
    `calendarOptionsNote`, so the sentence always reads.
  */
  const school = draft?.short ?? draft?.school ?? "the school"
  const semesterNames = (draft?.settings?.semesters ?? []).map(
    (row) => row.name
  )

  const note = lockedNote(field)
  const helpLabel = helpBoxLabel(field)
  const required = requiredToggle(field, row)
  const mode = optionsMode(field, row)

  const condition = field.condition
  const sources = earlierSources(steps, field, palette)
  /*
   * THE SOURCE IS LOOKED UP ACROSS EVERY STEP, not among `sources`. A
   * condition can outlive the ordering that made it legal — a reorder may
   * have moved the source below this field — and the editor still has to
   * name the field the condition actually reads rather than draw an empty
   * select over a condition that exists.
   */
  const source = steps
    .flatMap((step) => step.fields)
    .find((candidate) => candidate.id === condition?.fieldId)
  const valueControl = conditionValueControl(source, condition?.op ?? "is")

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
        onBlur={() =>
          label !== field.label &&
          commit({ label }, "label", () => setLabel(field.label))
        }
        disabled={!mayWrite}
        rows={2}
        aria-label={questionBoxLabel(field)}
        style={{ ...BOX, resize: "vertical" }}
      />
      <FieldRefusal refusal={refusal} at="label" />

      {helpLabel === null ? null : (
        <>
          <div style={LABEL}>{helpLabel}</div>
          <textarea
            value={help}
            onChange={(event) => setHelp(event.target.value)}
            onBlur={() =>
              help !== (field.help ?? "") &&
              /* Empty clears it; "" would store a blank where null means none. */
              commit({ help: help.trim() === "" ? null : help }, "help", () =>
                setHelp(field.help ?? "")
              )
            }
            disabled={!mayWrite}
            rows={2}
            placeholder={HELP_PLACEHOLDER}
            aria-label={helpLabel}
            style={{ ...BOX, fontSize: 12.5, resize: "vertical" }}
          />
          <FieldRefusal refusal={refusal} at="help" />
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
              commit(
                {
                  placeholder: placeholder.trim() === "" ? null : placeholder,
                },
                "placeholder",
                () => setPlaceholder(field.placeholder ?? "")
              )
            }
            disabled={!mayWrite}
            aria-label="Placeholder"
            style={{ ...BOX, fontSize: 12.5, padding: "8px 11px" }}
          />
          <FieldRefusal refusal={refusal} at="placeholder" />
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
            onClick={() => commit({ required: !field.required }, "required")}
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

      {required.shown ? <FieldRefusal refusal={refusal} at="required" /> : null}

      {mode === "none" ? null : (
        <>
          <div style={{ ...LABEL, margin: "16px 0 6px" }}>Options</div>

          {mode === "calendar" ? (
            /*
              FED BY THE SCHOOL'S CALENDAR — B223 §4.

              NOTHING TO PRESS AND NOTHING TO TYPE, which is the whole change:
              `f_start` used to carry year-embedded options of the
              "2026/2027 · first semester" kind, which B219 §26 forbids, and
              the registrar could edit them. §4's way out is that the options
              come from the school's own academic calendar, so this panel
              SAYS SO instead of offering a list.

              Same shell as the programme panel above — the two are the same
              kind of statement, "this list is not yours to edit, and here is
              where it comes from."
            */
            <div
              style={{
                background: "var(--panel)",
                borderRadius: 10,
                padding: "9px 11px",
                fontSize: 12,
                color: "var(--txt2)",
                lineHeight: 1.55,
              }}
            >
              {calendarOptionsNote(school, semesterNames)}
            </div>
          ) : mode === "programme" ? (
            /*
              THE PROGRAMME FIELD'S OWN PANEL — `:145-149`, behind the
              canvas's `progOn: f.type === "programme"` (`:535`).

              IT REPLACES THE WRONG PANEL, which is why this branch comes
              first. A programme field is `optionsPinned`, so it used to fall
              into `"pinned"` and draw the FEE-CONTRACT note — sending a
              registrar who wanted to change what students can choose to
              Fees & contract, where programmes are not edited. The canvas
              never draws that sentence here: its options panel excludes
              `programme` from `choice` (`:526`, `:536`) and gives the field
              a panel of its own.

              NO CHIPS AND NOTHING TO EDIT. The options are the school's OPEN
              programmes, resolved server-side from `programs`, so there is
              nothing on this panel to press — which is what the two
              sentences are for: they say where the list comes from and what
              an applicant will see.
            */
            <>
              <div
                style={{
                  background: "var(--panel)",
                  borderRadius: 10,
                  padding: "10px 12px",
                  fontSize: 12,
                  color: "var(--txt2)",
                  lineHeight: 1.55,
                }}
              >
                {PROGRAMME_OPTIONS_NOTE}
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  marginTop: 8,
                }}
              >
                {programmeList(
                  field.options ?? [],
                  draft?.programmeFacets ?? {}
                ).map((line) => (
                  <div
                    key={line}
                    style={{ fontSize: 12, color: "var(--txt2)" }}
                  >
                    {line}
                  </div>
                ))}
              </div>

              <div
                style={{
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginTop: 8,
                  lineHeight: 1.5,
                }}
              >
                {PROGRAMME_APPLICANTS_NOTE}
              </div>

              <FieldRefusal refusal={refusal} at="options" />
            </>
          ) : mode === "pinned" ? (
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
              <FieldRefusal refusal={refusal} at="options" />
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
                    onBlur={() =>
                      commit(
                        { options: optionsToSend(options) },
                        "options",
                        () => setOptions(field.options ?? [])
                      )
                    }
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
                        commit(
                          { options: optionsToSend(left) },
                          "options",
                          () => setOptions(field.options ?? [])
                        )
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
                    commit({ options: optionsToSend(next) }, "options", () =>
                      setOptions(field.options ?? [])
                    )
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

              <FieldRefusal refusal={refusal} at="options" />
            </>
          )}
        </>
      )}

      {showsLengthBounds(field, row) ? (
        <BoundsRow
          unit={BOUNDS_UNIT_CHARACTERS}
          minValue={minLength}
          maxValue={maxLength}
          onMin={setMinLength}
          onMax={setMaxLength}
          disabled={!mayWrite}
          commitMin={() =>
            commit({ minLength: boundToSend(minLength) }, "bounds", () =>
              setMinLength(boundToShow(field.minLength))
            )
          }
          commitMax={() =>
            commit({ maxLength: boundToSend(maxLength) }, "bounds", () =>
              setMaxLength(boundToShow(field.maxLength))
            )
          }
          below={
            <>
              {rangeInverted(minLength, maxLength) ? <Inverted /> : null}
              <FieldRefusal refusal={refusal} at="bounds" />
            </>
          }
        />
      ) : null}

      {/*
        THE LOCK TERM IN THIS GATE IS UNREACHABLE FROM THE SCREEN, because no
        locked field is a number type — the eleven are four short answers, an
        email, a phone, a state, three dropdowns and the consent box. Dropping
        it fails no mount test for that reason, and `showsNumberBounds` is
        covered directly where a locked number field can be handed in. It
        stays because the canvas gates both pairs with one condition.
      */}
      {showsNumberBounds(field, row) ? (
        <BoundsRow
          unit={BOUNDS_UNIT_VALUE}
          minValue={min}
          maxValue={max}
          onMin={setMin}
          onMax={setMax}
          disabled={!mayWrite}
          commitMin={() =>
            commit({ min: numberBoundToSend(min) }, "bounds", () =>
              setMin(field.min ?? "")
            )
          }
          commitMax={() =>
            commit({ max: numberBoundToSend(max) }, "bounds", () =>
              setMax(field.max ?? "")
            )
          }
          below={
            <>
              {rangeInverted(min, max) ? <Inverted /> : null}
              <FieldRefusal refusal={refusal} at="bounds" />
            </>
          }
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

                  commit({ accept: next }, "accept")
                }}
                style={CHIP(chip.on)}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <FieldRefusal refusal={refusal} at="accept" />

          <div style={LABEL}>Largest file</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {megabyteChips(field.maxMB).map((chip, index) => (
              <button
                key={chip.label}
                type="button"
                disabled={!mayWrite}
                aria-pressed={chip.on}
                onClick={() => commit({ maxMB: [1, 2, 5, 10][index] }, "maxMB")}
                style={CHIP(chip.on)}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <FieldRefusal refusal={refusal} at="maxMB" />
        </>
      ) : null}

      {/*
       * ===================================================================
       * B209 · THE RESULTS GRID'S PANEL
       * ===================================================================
       * `Registration Form Builder.dc.html:597-605`. The chips COMMIT ON
       * PRESS and hold no draft state, for the reason the condition's selects
       * do: a choice from a closed list is complete the moment it is made.
       * Only the two typed boxes are drafted and committed on blur.
       */}
      {(row?.takesExams ?? false) ? (
        <>
          <div style={{ ...LABEL, margin: "14px 0 6px" }}>Exams offered</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {examChips(
              draft?.examReference?.exams ?? [],
              field.exams ?? []
            ).map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={!mayWrite}
                aria-pressed={chip.on}
                onClick={() => {
                  const next = examsAfterToggling(field.exams ?? [], chip.label)

                  /*
                   * THE LAST EXAM CANNOT GO. `exams` is `array|min:1` on the
                   * server, and this is the builder's own refusal rather
                   * than a 422 — the same shape the accepted-files strip
                   * already uses.
                   */
                  if (next === null) {
                    setRefusal({ at: "exams", said: KEEP_ONE_EXAM })

                    return
                  }

                  commit({ exams: next }, "exams")
                }}
                style={CHIP(chip.on)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/*
           * THE FREE BOX, which is why `exams` is NOT allow-listed against the
           * catalogue on the server: a registrar-authored name is a value this
           * screen produces.
           */}
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <input
              value={examToAdd}
              disabled={!mayWrite}
              placeholder={ANOTHER_EXAM_PLACEHOLDER}
              onChange={(event) => setExamToAdd(event.target.value)}
              style={{ ...BOX, flex: 1, minWidth: 0 }}
            />
            <button
              type="button"
              disabled={!mayWrite}
              onClick={() => {
                const typed = examToAdd.trim()

                if (typed === "") {
                  return
                }

                if (!(field.exams ?? []).includes(typed)) {
                  commit({ exams: [...(field.exams ?? []), typed] }, "exams")
                }

                setExamToAdd("")
              }}
              style={{
                background: "none",
                border: 0,
                fontSize: 12,
                fontWeight: 500,
                color: "var(--accent)",
                cursor: "pointer",
                alignSelf: "center",
              }}
            >
              Add
            </button>
          </div>
          <FieldRefusal refusal={refusal} at="exams" />

          <div style={{ ...LABEL, margin: "14px 0 6px" }}>Sittings</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {SITTINGS_CHOICES.map((choice) => (
              <button
                key={choice.value}
                type="button"
                disabled={!mayWrite}
                aria-pressed={(field.sittings ?? 1) === choice.value}
                onClick={() => commit({ sittings: choice.value }, "sittings")}
                style={CHIP((field.sittings ?? 1) === choice.value)}
              >
                {choice.label}
              </button>
            ))}
          </div>

          <div style={{ ...LABEL, margin: "14px 0 6px" }}>Credit</div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {CREDIT_CHOICES.map((credit) => (
              <button
                key={credit}
                type="button"
                disabled={!mayWrite}
                aria-pressed={(field.credit ?? "C6") === credit}
                onClick={() => commit({ credit }, "credit")}
                style={CHIP((field.credit ?? "C6") === credit)}
              >
                {creditChipLabel(credit)}
              </button>
            ))}
          </div>

          <div style={{ ...LABEL, margin: "14px 0 6px" }}>Credits needed</div>
          <input
            value={creditsNeeded}
            disabled={!mayWrite}
            inputMode="numeric"
            onChange={(event) => setCreditsNeeded(event.target.value)}
            onBlur={() =>
              commit(
                { minCredits: clampCreditsNeeded(creditsNeeded) },
                "minCredits",
                () => setCreditsNeeded(String(field.minCredits ?? 0))
              )
            }
            style={{ ...BOX, width: 80 }}
          />
          <FieldRefusal refusal={refusal} at="minCredits" />

          <div style={{ ...LABEL, margin: "14px 0 6px" }}>
            Required subjects
          </div>
          {(field.mustSubjects ?? []).map((subject) => (
            <div
              key={subject}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12.5,
                padding: "3px 0",
              }}
            >
              <span>{subject}</span>
              <button
                type="button"
                disabled={!mayWrite}
                aria-label={`Stop requiring ${subject}`}
                onClick={() =>
                  commit(
                    {
                      mustSubjects: (field.mustSubjects ?? []).filter(
                        (each) => each !== subject
                      ),
                    },
                    "mustSubjects"
                  )
                }
                style={{
                  marginLeft: "auto",
                  background: "none",
                  border: 0,
                  color: "var(--txt3)",
                  cursor: "pointer",
                  fontSize: 14,
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>
          ))}
          <select
            value=""
            disabled={!mayWrite}
            aria-label="Add a required subject"
            onChange={(event) => {
              if (event.target.value === "") {
                return
              }

              commit(
                {
                  mustSubjects: [
                    ...(field.mustSubjects ?? []),
                    event.target.value,
                  ],
                },
                "mustSubjects"
              )
            }}
            style={{ ...BOX, width: "100%", marginTop: 4 }}
          >
            <option value="">{ADD_REQUIRED_SUBJECT}</option>
            {(draft?.examReference?.subjects ?? [])
              .filter(
                (subject) => !(field.mustSubjects ?? []).includes(subject)
              )
              .map((subject) => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
          </select>
          <FieldRefusal refusal={refusal} at="mustSubjects" />

          {/* The rule, read back to the registrar in words. */}
          <div
            style={{
              background: "var(--panel)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 12,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 12,
            }}
          >
            {resultsRuleLine(field)}
          </div>
        </>
      ) : null}

      {/*
       * ===================================================================
       * B209 · THE REPEATING GROUP'S PANEL
       * ===================================================================
       * `Registration Form Builder.dc.html:607-614`. The sub-question list is
       * written by REPLACING the whole array, which is how every control on
       * this panel edits it — so there is no per-question route to keep in
       * step with this one.
       */}
      {(row?.repeats ?? false) ? (
        <>
          <div style={{ ...LABEL, margin: "14px 0 6px" }}>
            What each one is called
          </div>
          <input
            value={itemLabel}
            disabled={!mayWrite}
            onChange={(event) => setItemLabel(event.target.value)}
            onBlur={() =>
              commit({ itemLabel }, "itemLabel", () =>
                setItemLabel(field.itemLabel ?? "")
              )
            }
            style={{ ...BOX, width: "100%" }}
          />
          <FieldRefusal refusal={refusal} at="itemLabel" />

          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <div>
              <div style={{ ...LABEL, marginBottom: 6 }}>At least</div>
              <input
                value={minItems}
                disabled={!mayWrite}
                inputMode="numeric"
                onChange={(event) => setMinItems(event.target.value)}
                onBlur={() =>
                  commit(
                    { minItems: clampMinItems(minItems) },
                    "minItems",
                    () => setMinItems(String(field.minItems ?? 0))
                  )
                }
                style={{ ...BOX, width: 72 }}
              />
            </div>
            <div>
              <div style={{ ...LABEL, marginBottom: 6 }}>At most</div>
              <input
                value={maxItems}
                disabled={!mayWrite}
                inputMode="numeric"
                onChange={(event) => setMaxItems(event.target.value)}
                onBlur={() =>
                  commit(
                    { maxItems: clampMaxItems(maxItems) },
                    "maxItems",
                    () => setMaxItems(String(field.maxItems ?? 1))
                  )
                }
                style={{ ...BOX, width: 72 }}
              />
            </div>
          </div>
          <FieldRefusal refusal={refusal} at="minItems" />
          <FieldRefusal refusal={refusal} at="maxItems" />

          <div style={{ ...LABEL, margin: "14px 0 6px" }}>
            Questions inside it
          </div>
          <SubQuestionEditor
            field={field}
            mayWrite={mayWrite}
            onWrite={(subFields) => commit({ subFields }, "subFields")}
          />
          <FieldRefusal refusal={refusal} at="subFields" />

          <div
            style={{
              background: "var(--panel)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 12,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 12,
            }}
          >
            {groupRuleLine(field)}
          </div>
        </>
      ) : null}

      {conditionSectionShown(row) ? (
        <div
          style={{
            borderTop: "1px solid var(--line)",
            marginTop: 16,
            paddingTop: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              role="switch"
              aria-checked={condition !== null}
              aria-label={CONDITION_TOGGLE_LABEL}
              disabled={!mayWrite}
              onClick={() => {
                if (condition !== null) {
                  commit(conditionOffPatch(), "condition")

                  return
                }

                const patch = conditionOnPatch(sources)

                /*
                 * NOTHING IS SENT WHEN THERE IS NOTHING TO DEPEND ON. The
                 * toast says so and the switch stays off, which is the
                 * canvas's `this.say(...)` — not a disabled control, because
                 * the fact is about the form's shape and stops being true as
                 * soon as a field is added above.
                 */
                if (patch === null) {
                  toast.error(NO_EARLIER_FIELD)

                  return
                }

                commit(patch, "condition")
              }}
              style={{
                position: "relative",
                width: 34,
                height: 18,
                flex: "0 0 34px",
                borderRadius: 999,
                background:
                  condition !== null ? "var(--accent)" : "var(--line-strong)",
                cursor: mayWrite ? "pointer" : "default",
                border: "none",
                padding: 0,
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 2,
                  left: condition !== null ? 18 : 2,
                  width: 14,
                  height: 14,
                  borderRadius: 999,
                  background: "#fff",
                  boxShadow: "0 1px 3px rgba(8,12,18,.3)",
                }}
              />
            </button>
            <span style={{ fontSize: 13 }}>{CONDITION_TOGGLE_LABEL}</span>
          </div>

          {condition === null ? null : (
            <>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  marginTop: 10,
                }}
              >
                <select
                  value={String(condition.fieldId)}
                  onChange={(event) =>
                    commit(
                      conditionSourcePatch(
                        Number(event.target.value),
                        condition.op
                      ),
                      "condition"
                    )
                  }
                  disabled={!mayWrite}
                  aria-label="The field this one depends on"
                  style={SELECT}
                >
                  {/*
                   * THE SOURCE IS LISTED EVEN WHEN IT IS NO LONGER OFFERABLE.
                   * A reorder can leave a condition pointing at a field that
                   * is now below this one; without this row the select would
                   * show a blank and the registrar could not read what the
                   * condition says before changing it.
                   */}
                  {sources.some((entry) => entry.id === condition.fieldId) ||
                  source === undefined ? null : (
                    <option value={String(condition.fieldId)}>
                      {source.label}
                    </option>
                  )}
                  {sources.map((entry) => (
                    <option key={entry.id} value={String(entry.id)}>
                      {entry.label}
                    </option>
                  ))}
                </select>

                <select
                  value={condition.op}
                  onChange={(event) =>
                    commit(
                      conditionOpPatch(
                        condition.fieldId,
                        event.target.value,
                        condition.value
                      ),
                      "condition"
                    )
                  }
                  disabled={!mayWrite}
                  aria-label="How the answer is compared"
                  style={SELECT}
                >
                  {CONDITION_OPERATORS.map((operator) => (
                    <option key={operator.value} value={operator.value}>
                      {operator.label}
                    </option>
                  ))}
                </select>

                {valueControl.kind === "select" ? (
                  <select
                    value={condition.value ?? ""}
                    onChange={(event) =>
                      commit(
                        conditionValuePatch(
                          condition.fieldId,
                          condition.op,
                          event.target.value
                        ),
                        "condition"
                      )
                    }
                    disabled={!mayWrite}
                    aria-label="The answer it depends on"
                    style={SELECT}
                  >
                    <option value="">{CONDITION_VALUE_PROMPT}</option>
                    {valueControl.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : null}

                {valueControl.kind === "text" ? (
                  <input
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onBlur={() =>
                      value !== (condition.value ?? "") &&
                      commit(
                        conditionValuePatch(
                          condition.fieldId,
                          condition.op,
                          value
                        ),
                        "condition",
                        () => setValue(condition.value ?? "")
                      )
                    }
                    disabled={!mayWrite}
                    placeholder={CONDITION_VALUE_PLACEHOLDER}
                    aria-label="The answer it depends on"
                    style={{ ...SELECT, fontFamily: "inherit" }}
                  />
                ) : null}
              </div>

              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 6,
                  lineHeight: 1.5,
                }}
              >
                {CONDITION_NOTE}
              </div>
            </>
          )}

          <FieldRefusal refusal={refusal} at="condition" />
        </div>
      ) : null}

      {/*
        THIS GATE IS NOT MOUNT-TESTABLE, and replacing it with `true` fails
        no test — which is a fact about the screen, not a gap in the suite.
        The screen selects a field only out of `selected.fields`, so a field
        that is NOT in a step can never be the one open here; the consent
        box, the only such field, is carried on `draft.consent`. The gate is
        covered directly in field-actions.test.ts, where the field is handed
        in rather than clicked. It stays because the panel is a component,
        not a screen, and the next caller may not be the screen.
      */}
      {showsFieldFooter(steps, field) ? (
        <div
          style={{
            borderTop: "1px solid var(--line)",
            marginTop: 16,
            paddingTop: 14,
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {STEP_PICKER_LABEL}
          </span>
          <select
            value={String(homeStepId(steps, field) ?? "")}
            onChange={(event) =>
              moveToStep.mutate(
                { fieldId: field.id, stepId: Number(event.target.value) },
                {
                  onError: (error: unknown) =>
                    setRefusal({
                      at: "footer",
                      said: refusalSentence(error, draft),
                    }),
                }
              )
            }
            disabled={!mayWrite}
            aria-label="The step this field is on"
            style={SELECT}
          >
            {stepChoices(steps).map((step) => (
              <option key={step.id} value={String(step.id)}>
                {step.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!mayWrite}
            onClick={() =>
              duplicate.mutate(
                { fieldId: field.id, label: copyLabel(field.label) },
                {
                  onSuccess: (answer) => {
                    setRefusal(null)
                    toast.success(DUPLICATED_TOAST)

                    /*
                     * THE COPY IS FOUND IN THE ANSWER, because no builder
                     * write returns the row it wrote — only the whole draft.
                     * Nothing happens to the selection if it cannot be
                     * identified; opening the wrong field would be worse
                     * than staying put.
                     */
                    const copy = duplicatedFieldId(answer.draft.steps, field)

                    if (copy !== null) {
                      onSelectField(copy)
                    }
                  },
                  onError: (error: unknown) =>
                    setRefusal({
                      at: "footer",
                      said: refusalSentence(error, draft),
                    }),
                }
              )
            }
            aria-label={DUPLICATE_ACCESSIBLE_NAME}
            style={{
              marginLeft: "auto",
              fontSize: 12,
              color: "var(--txt2)",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              padding: "6px 11px",
              cursor: mayWrite ? "pointer" : "default",
              background: "none",
              fontFamily: "inherit",
            }}
          >
            {DUPLICATE_LABEL}
          </button>

          {/*
            HIDDEN ON A LOCKED FIELD rather than refused — this module's
            settled pattern for a destructive action the server would turn
            down. The B110 sentence stays for the race where a field becomes
            locked between the read and the press.
          */}
          {canDeleteField(field) ? (
            <button
              type="button"
              disabled={!mayWrite}
              /*
               * IT ASKS FIRST (B113.1). There is no Undo — a hard row delete
               * with no restore route, which also clears the conditionals of
               * every field that depended on this one, and no replay can put
               * those back. The confirm is the whole of the safety net.
               */
              onClick={() => setConfirming(confirmFieldDelete(field.label))}
              style={{
                fontSize: 12,
                color: "var(--neg)",
                padding: "6px 4px",
                cursor: mayWrite ? "pointer" : "default",
                background: "none",
                border: "none",
                fontFamily: "inherit",
              }}
              aria-label={DELETE_ACCESSIBLE_NAME}
              ref={deleteButton}
            >
              {DELETE_LABEL}
            </button>
          ) : null}

          <div style={{ flexBasis: "100%" }}>
            <FieldRefusal refusal={refusal} at="footer" />
          </div>

          <ConfirmDialog
            confirm={confirming}
            returnFocusTo={deleteButton}
            onCancel={() => setConfirming(null)}
            onConfirm={() => {
              const named = field.label

              setConfirming(null)
              remove.mutate(
                { fieldId: field.id },
                {
                  onSuccess: () => {
                    setRefusal(null)
                    toast.success(removedFieldToast(named))
                    onSelectField(selectionAfterFieldRemoval())
                  },
                  onError: (error: unknown) =>
                    setRefusal({
                      at: "footer",
                      said: refusalSentence(error, draft),
                    }),
                }
              )
            }}
          />
        </div>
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
  below,
}: {
  unit: string
  minValue: string
  maxValue: string
  onMin: (value: string) => void
  onMax: (value: string) => void
  disabled: boolean
  commitMin: () => void
  commitMax: () => void
  /** Drawn under the row: the inverted-range note and any refusal. */
  below: ReactNode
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
      {/*
        DRAWN UNCONDITIONALLY. A `unit === ""` branch stood here while the
        number pair passed an empty string, which was the bug — the canvas
        draws "value" there. Both callers now pass a word, so re-adding that
        branch is an EQUIVALENT mutant rather than a surviving one: nothing
        reaches it, so it changes no behaviour and no test can see it.
      */}
      <span style={{ color: "var(--txt4)" }}>{unit}</span>
      {/* The row wraps, so the note takes a full-width line of its own. */}
      <div style={{ flexBasis: "100%" }}>{below}</div>
    </div>
  )
}

/** One control's refusal, drawn under it (B110). */
function FieldRefusal({
  refusal,
  at,
}: {
  refusal: { at: string; said: string } | null
  at: string
}): ReactNode {
  return refusal?.at === at ? (
    <div
      role="alert"
      style={{
        fontSize: 11.5,
        color: "var(--neg)",
        marginTop: 6,
        lineHeight: 1.5,
      }}
    >
      {refusal.said}
    </div>
  ) : null
}

/**
 * The min-above-max note (B110 §2).
 *
 * IT IS NOT A REFUSAL AND THE WRITE WENT THROUGH — "a half-typed pair is a
 * normal state". What stops a form like this being published is the
 * checklist's own `FIELD_RANGE_INVERTED`, which is shipped; this note is the
 * first of B110 §2's three layers, not the whole of the rule.
 */
function Inverted() {
  return (
    <div
      style={{
        fontSize: 11.5,
        color: "var(--neg)",
        marginTop: 6,
        lineHeight: 1.5,
      }}
    >
      {RANGE_INVERTED}
    </div>
  )
}
