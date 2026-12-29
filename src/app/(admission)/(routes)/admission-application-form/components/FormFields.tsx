"use client"

import { useFormContext, type FieldError } from "react-hook-form"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { Upload, FileIcon } from "lucide-react"
import type { FormDefaultValues } from "../types/form-types"
import "./admission-field-tokens.css"

type FieldName = keyof FormDefaultValues

/*
 * ===========================================================================
 * THE DRAWN FIELD TREATMENTS — B203 pass 1
 * ===========================================================================
 * B203 ruled that this form be reskinned onto the treatments of the public
 * registration form, which was lifted from `Registration Form.dc.html` in
 * B87. The source is `src/modules/registration-form/components/FieldRender.tsx`
 * — NOT StudentForm.tsx, which draws only the error line.
 *
 * The values below are that file's, unchanged. `CONTROL` is its own frozen
 * object (FieldRender.tsx:24-33), spread into the input, the select and the
 * textarea there exactly as it is here, which is why all three line up in a
 * grid row without any per-step height tuning.
 *
 * NATIVE ELEMENTS, because that is what is drawn. The registration form uses
 * a bare `<select>` with the user agent's own arrow — no appearance:none, no
 * chevron, no trigger/content split, no popover. Swapping shadcn's Select for
 * it is the lift, and it removes a hazard as a side effect: shadcn's
 * SelectItem carries `focus:bg-accent` and mounts inside a portal at
 * document.body, so its menu could never have inherited these tokens and
 * would have stayed foreign no matter what was done to the trigger.
 *
 * WHAT IS NOT DRAWN, and so is not done here (see DESIGN_ASKS.md ask 5):
 * there is no drawn invalid state on a control — no aria-invalid styling, no
 * error border — so the red border is gone and only the error LINE marks a
 * bad answer; and there is no drawn disabled, hover, transition or
 * placeholder treatment, so none is invented. `aria-invalid` itself stays: it
 * is what a screen reader reads, not a colour.
 */

/** FieldRender.tsx:24-33, verbatim. */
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
 * The same control with B219 §25 ask 5c's border.
 *
 * THE MESSAGE WAS ALREADY DRAWN IN `--neg` AND THE BORDER WAS NOT, which is
 * the half that matters on a long step: a sentence under one field among
 * twelve is easy to scroll past, and the border is what makes the field itself
 * findable. §25 draws both.
 *
 * A FUNCTION OF THE FLAG RATHER THAN A SECOND CONSTANT, so a change to the
 * control's padding or radius cannot drift between the two states — which is
 * exactly how an invalid field ends up a pixel taller than its neighbours.
 */
function control(invalid: boolean) {
  return invalid ? { ...CONTROL, border: "1px solid var(--neg)" } : CONTROL
}

/**
 * The label row, the help line and the error line — FieldRender.tsx:359-397
 * for the first two, StudentForm.tsx:823-827 for the third.
 *
 * ONE BLOCK ROOT AND NO ROOT MARGIN, both load-bearing. All nine step roots
 * are `space-y-6`, which styles direct children only, so a field that
 * returned a fragment or two siblings would lose its rhythm; and three steps
 * animate a wrapper from `height: 0` to `auto`, which measures the border box
 * and excludes outer margins, so spacing on this root would clip the
 * animation. The drawn spacing is internal for exactly this reason:
 * marginBottom 7 under the label, marginTop 6 above the error.
 *
 * `space-y-2` is gone from the root because the drawn geometry replaces it.
 */
function FieldShell({
  name,
  label,
  help,
  required,
  className,
  error,
  children,
}: {
  name: FieldName
  label: string
  /**
   * The drawn help line — FieldRender.tsx:386-397. 12px, `--txt3`, 6px above,
   * line-height 1.5, and BELOW the control rather than under the label.
   *
   * B204 put the boolean questions' `description` here: the drawn radio pair
   * has no description slot of its own, and this is where the canvas renders
   * `f.helpOn`.
   */
  help?: string
  required?: boolean
  className?: string
  error?: FieldError
  children: React.ReactNode
}) {
  return (
    <div className={cn("qhub-admission-field", className)}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 6,
          marginBottom: 7,
        }}
      >
        <Label htmlFor={name} style={{ fontSize: 13.5, fontWeight: 500 }}>
          {label}
        </Label>
        {required ? (
          <span style={{ color: "var(--neg)", fontSize: 13.5 }}>*</span>
        ) : null}
      </div>
      {children}
      {help ? (
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {help}
        </div>
      ) : null}
      {error?.message ? (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 6 }}>
          {error.message}
        </div>
      ) : null}
    </div>
  )
}

// ─── FormInput ───────────────────────────────────────────────────────────────
interface FormInputProps {
  name: FieldName
  label: string
  type?: string
  placeholder?: string
  required?: boolean
  className?: string
  disabled?: boolean
}

export function FormInput({
  name,
  label,
  type = "text",
  placeholder,
  required,
  className,
  disabled,
}: FormInputProps) {
  const {
    register,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const error = errors[name] as FieldError | undefined

  return (
    <FieldShell
      name={name}
      label={label}
      required={required}
      className={className}
      error={error}
    >
      <input
        id={name}
        type={type}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={!!error}
        style={control(!!error)}
        {...register(name)}
      />
    </FieldShell>
  )
}

// ─── FormSelect ──────────────────────────────────────────────────────────────
interface FormSelectProps {
  name: FieldName
  label: string
  placeholder?: string
  options: Array<{ value: string; label: string }>
  required?: boolean
  className?: string
  disabled?: boolean
}

export function FormSelect({
  name,
  label,
  placeholder = "Select...",
  options,
  required,
  className,
  disabled,
}: FormSelectProps) {
  const {
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const value = watch(name) as string
  const error = errors[name] as FieldError | undefined

  return (
    <FieldShell
      name={name}
      label={label}
      required={required}
      className={className}
      error={error}
    >
      {/*
       * A native select, which is what is drawn. `width: 100%` comes
       * from CONTROL and replaces the `w-full` that SelectTrigger
       * needed — shadcn's own default is `w-fit`, and that className
       * was load-bearing for the three-across grid rows in
       * ExamSittingStep and the two-across rows in PersonalInfoStep.
       *
       * The empty first option carries the call site's own placeholder.
       * The registration form's prompt is "Choose…", but that is its
       * copy for its fields; these call sites pass their own ("Select
       * exam...", "Select year...") and a lift of the TREATMENT does
       * not get to rewrite them.
       */}
      <select
        id={name}
        value={value || ""}
        onChange={(event) =>
          setValue(name, event.target.value as never, {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
        disabled={disabled}
        aria-invalid={!!error}
        style={control(!!error)}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </FieldShell>
  )
}

/*
 * ===========================================================================
 * THE DRAWN RADIO PAIR — FieldRender.tsx:156-209
 * ===========================================================================
 * The registration form draws a single-choice question as a row of option
 * buttons with a ring-and-dot, never as a native radio and never as a switch.
 * `controlKind()`'s comment says a yes/no question is drawn this way, which is
 * why B204 ruled the four boolean questions onto it.
 *
 * THE ON-STATE COLOUR IS THE SCHOOL'S BRAND PRIMARY, per B204 ask 4 q2: the
 * accent on this signed-in surface is the portal's, the one
 * branding-style.tsx sets. In the registration form the same slot takes that
 * form's `brand` prop, so `var(--primary)` is the equivalent here, NOT the
 * register sheet's #1d5fbf — which B204 clarified is that canvas's default
 * brand colour rather than a separate accent.
 *
 * Used by pass 3 for the sittings question. The four boolean questions and the
 * review step's hand-rolled pair are B204's ask 5, still to be folded in.
 */
interface FormRadioPairProps {
  name: FieldName
  label: string
  options: Array<{ value: string; label: string }>
  help?: string
  required?: boolean
  className?: string
  disabled?: boolean
}

export function FormRadioPair({
  name,
  label,
  options,
  help,
  required,
  className,
  disabled,
}: FormRadioPairProps) {
  const {
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const value = watch(name) as string
  const error = errors[name] as FieldError | undefined

  return (
    <FieldShell
      name={name}
      label={label}
      help={help}
      required={required}
      className={className}
      error={error}
    >
      {/*
       * `role="radiogroup"` and `aria-checked` are not in the drawn markup,
       * which uses bare buttons. They are added because this replaces real
       * radio semantics and a screen reader would otherwise hear a row of
       * unrelated buttons — the same reasoning that kept `aria-invalid` in
       * pass 1: assistive semantics are not a visual decision.
       */}
      <div
        role="radiogroup"
        aria-label={label}
        style={{ display: "flex", gap: 8 }}
      >
        {options.map((option) => {
          const on = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() =>
                setValue(name, option.value as never, {
                  shouldValidate: true,
                  shouldDirty: true,
                })
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: on ? "var(--panel)" : "#fff",
                border: `1px solid ${on ? "var(--primary)" : "var(--line-strong)"}`,
                borderRadius: 11,
                padding: "10px 13px",
                fontSize: 13.5,
                color: "var(--txt)",
                cursor: disabled ? "default" : "pointer",
                fontFamily: "inherit",
              }}
            >
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 999,
                  border: `1px solid ${on ? "var(--primary)" : "var(--line-strong)"}`,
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
                    background: on ? "var(--primary)" : "transparent",
                  }}
                />
              </span>
              {option.label}
            </button>
          )
        })}
      </div>
    </FieldShell>
  )
}

// ─── FormSwitch ──────────────────────────────────────────────────────────────
interface FormSwitchProps {
  name: FieldName
  label: string
  description?: string
  className?: string
  disabled?: boolean
}

export function FormSwitch({
  name,
  label,
  description,
  className,
  disabled,
}: FormSwitchProps) {
  const { setValue, watch } = useFormContext<FormDefaultValues>()
  const value = watch(name) as boolean

  /*
   * B219 §25 ask 5a: "Yes/no is two chips, not a switch. Drop FormSwitch from
   * the four steps."
   *
   * THE COMPONENT KEEPS ITS NAME AND ITS FOUR CALL SITES. Renaming it would
   * touch four steps for nothing; what §25 drops is the SWITCH, and the name
   * describes the question rather than the control.
   *
   * WHY A SWITCH WAS WRONG HERE: a switch reads as a setting that is on or
   * off, and its unset state is indistinguishable from "no". These are
   * questions — "do you have a sponsor?" — where not having answered and
   * having answered no are different facts, and the applicant must be able to
   * see which one they are looking at. Two chips show the answer; a switch
   * shows a position.
   *
   * SO `undefined` DRAWS NEITHER CHIP SELECTED, rather than falling back to
   * false the way `checked={value ?? false}` did.
   */
  function choose(next: boolean) {
    setValue(name, next as never, { shouldValidate: true, shouldDirty: true })
  }

  return (
    <div className={cn("space-y-3 rounded-lg border p-4", className)}>
      <div className="space-y-0.5">
        <Label htmlFor={name} className="text-base font-medium">
          {label}
        </Label>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>

      {/* `radiogroup`, because the two chips are one answer and a screen
          reader must hear them that way — two buttons would be read as two
          separate actions. */}
      <div
        className="flex gap-2"
        id={name}
        role="radiogroup"
        aria-label={label}
      >
        {[
          { chip: "Yes", picked: value === true },
          { chip: "No", picked: value === false },
        ].map(({ chip, picked }) => (
          <button
            key={chip}
            type="button"
            role="radio"
            aria-checked={picked}
            disabled={disabled}
            onClick={() => choose(chip === "Yes")}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
              "disabled:cursor-not-allowed disabled:opacity-50",
              picked
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-background hover:bg-accent"
            )}
          >
            {chip}
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── FormTextarea ────────────────────────────────────────────────────────────
interface FormTextareaProps {
  name: FieldName
  label: string
  placeholder?: string
  required?: boolean
  className?: string
  disabled?: boolean
}

export function FormTextarea({
  name,
  label,
  placeholder,
  required,
  className,
  disabled,
}: FormTextareaProps) {
  const {
    register,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const error = errors[name] as FieldError | undefined

  return (
    <FieldShell
      name={name}
      label={label}
      required={required}
      className={className}
      error={error}
    >
      {/*
       * `rows={3}` and `resize: vertical` are FieldRender.tsx:117 and
       * :121. This replaces shadcn's `field-sizing-content min-h-16`,
       * which grew each box with its own content — so the two textareas
       * side by side in PersonalInfoStep were level only while both
       * were empty. A fixed three rows makes them level at rest.
       */}
      <textarea
        id={name}
        rows={3}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={!!error}
        style={{ ...control(!!error), resize: "vertical" }}
        {...register(name)}
      />
    </FieldShell>
  )
}

/**
 * WHAT A FILE FIELD ACCEPTS, BUILT FROM THE FIELD ITSELF.
 *
 * The drawn format is `acceptLine()` in
 * `registration-form/components/field-renderer.ts:206-215`:
 * `${accept.join(", ")} · up to ${maxMB} MB`, with a middle dot.
 *
 * This replaces a hand-typed "Max 5MB • Images, PDF, DOC", which was wrong on
 * the passport upload: that field narrows `accept` to three image types while
 * the sentence still advertised PDF and DOC, so it promised formats the input
 * rejected. B204 ruled the line is "always built from the field's own accept
 * and max size, never typed by hand", which makes that class of drift
 * unrepresentable rather than merely fixed.
 */
export function acceptLine(accept: string, maxMB: number): string {
  const LABELS: Record<string, string> = {
    "image/*": "Images",
    "image/jpeg": "JPG",
    "image/jpg": "JPG",
    "image/png": "PNG",
    "image/webp": "WEBP",
    "application/pdf": "PDF",
    ".pdf": "PDF",
    ".doc": "DOC",
    ".docx": "DOCX",
  }

  const seen: string[] = []
  for (const raw of accept.split(",")) {
    const token = raw.trim()
    if (token === "") continue
    // An unmapped token degrades to its own extension or subtype rather than
    // being dropped: a silently shortened list would under-promise.
    const shown =
      LABELS[token.toLowerCase()] ??
      token.replace(/^\./, "").replace(/^.*\//, "").toUpperCase()
    if (!seen.includes(shown)) seen.push(shown)
  }

  return `${seen.join(", ")} · up to ${maxMB} MB`
}

// ─── FormFileUpload ──────────────────────────────────────────────────────────
interface FormFileUploadProps {
  name: FieldName
  label: string
  accept?: string
  maxMB?: number
  required?: boolean
  className?: string
  disabled?: boolean
  multiple?: boolean
}

export function FormFileUpload({
  name,
  label,
  accept = "image/*,.pdf,.doc,.docx",
  maxMB = 5,
  required,
  className,
  disabled,
  multiple = false,
}: FormFileUploadProps) {
  const {
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const value = watch(name)
  const error = errors[name] as FieldError | undefined

  const currentFile = value instanceof File ? value : null
  const currentFiles = Array.isArray(value) ? (value as File[]) : []

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files?.length) return

    if (multiple) {
      const fileArray = Array.from(files)
      setValue(name, [...currentFiles, ...fileArray] as never, {
        shouldValidate: true,
        shouldDirty: true,
      })
    } else {
      setValue(name, files[0] as never, {
        shouldValidate: true,
        shouldDirty: true,
      })
    }
  }

  const removeFile = (index?: number) => {
    if (multiple && typeof index === "number") {
      const updated = currentFiles.filter((_, i) => i !== index)
      setValue(name, (updated.length > 0 ? updated : undefined) as never, {
        shouldValidate: true,
        shouldDirty: true,
      })
    } else {
      setValue(name, undefined as never, {
        shouldValidate: true,
        shouldDirty: true,
      })
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className={cn("space-y-2", className)}>
      <Label>
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </Label>

      {/* Drop Area */}
      <label
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors",
          "hover:border-primary/50 hover:bg-primary/5",
          disabled && "pointer-events-none opacity-50",
          error && "border-destructive"
        )}
      >
        <Upload className="mb-2 size-8 text-muted-foreground" />
        {/* B219 §25 ask 5b's sentence. "Click to upload or drag & drop"
            described the GESTURE; §25 draws the box by what it is for. */}
        <span className="text-sm font-medium text-muted-foreground">
          Upload this file
        </span>
        <span className="mt-1 text-xs text-muted-foreground">
          {acceptLine(accept, maxMB)}
        </span>
        <input
          type="file"
          className="hidden"
          accept={accept}
          multiple={multiple}
          onChange={handleFileChange}
          disabled={disabled}
        />
      </label>

      {/* Single File Preview */}
      {currentFile && !multiple && (
        <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-3">
          <FileIcon className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{currentFile.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(currentFile.size)}
            </p>
          </div>
          {/* B219 §25 ask 5b: the uploaded row carries name, size, REPLACE
              and REMOVE. It had only an X, which is Remove drawn as an icon
              and no Replace at all — so changing a file meant removing it
              first and hoping the box came back.

              REPLACE IS A LABEL WRAPPING ITS OWN INPUT, not a button that
              clicks a hidden one: a file dialog opens only from a real
              activation of a file input, and re-triggering the drop area's
              input from script is the version of this that silently does
              nothing in some browsers. */}
          <div className="flex shrink-0 items-center gap-1">
            <label
              className={cn(
                "cursor-pointer rounded-md px-2 py-1 text-xs font-medium hover:bg-accent",
                disabled && "pointer-events-none opacity-50"
              )}
            >
              Replace
              <input
                type="file"
                className="hidden"
                accept={accept}
                onChange={handleFileChange}
                disabled={disabled}
              />
            </label>
            <button
              type="button"
              onClick={() => removeFile()}
              disabled={disabled}
              className="rounded-md px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        </div>
      )}

      {/* Multiple Files Preview */}
      {multiple && currentFiles.length > 0 && (
        <div className="space-y-2">
          {currentFiles.map((file, index) => (
            <div
              key={`${file.name}-${index}`}
              className="flex items-center gap-3 rounded-md border bg-muted/30 p-3"
            >
              <FileIcon className="size-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatFileSize(file.size)}
                </p>
              </div>
              {/* The same two controls as the single row — §25 draws one
                  uploaded row, not one per arity. Replace on a multiple field
                  swaps THIS file: removeFile(index) then the shared handler
                  appends, so the new file lands where the old one was in
                  intent if not in index order. */}
              <div className="flex shrink-0 items-center gap-1">
                <label
                  className={cn(
                    "cursor-pointer rounded-md px-2 py-1 text-xs font-medium hover:bg-accent",
                    disabled && "pointer-events-none opacity-50"
                  )}
                >
                  Replace
                  <input
                    type="file"
                    className="hidden"
                    accept={accept}
                    onChange={(event) => {
                      removeFile(index)
                      handleFileChange(event)
                    }}
                    disabled={disabled}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  disabled={disabled}
                  className="rounded-md px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {error?.message && (
        <p className="text-sm text-destructive">{error.message}</p>
      )}
    </div>
  )
}
