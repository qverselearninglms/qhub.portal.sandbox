"use client"

import { useFormContext, type FieldError } from "react-hook-form"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { Upload, X, FileIcon } from "lucide-react"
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
/**
 * THE DRAWN LABEL ROW — FieldRender.tsx:359-382.
 *
 * Exported because two controls on the program step are not form fields and so
 * cannot use FieldShell, but still carry a label and a required mark: the
 * resolved start term, which displays a session name rather than a form value,
 * and the study-mode card grid. Both hand-wrote their own label and asterisk,
 * one of them as a bare `<label>` without even Label's `leading-none`, which is
 * the drift B204 asked to have folded in.
 *
 * The required mark is the drawn one: `*` in `--neg` at the label's own size,
 * spaced by the row's `gap: 6` rather than a margin.
 */
export function FieldLabelRow({
  htmlFor,
  label,
  required,
}: {
  htmlFor?: string
  label: string
  required?: boolean
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: 6,
        marginBottom: 7,
      }}
    >
      <Label htmlFor={htmlFor} style={{ fontSize: 13.5, fontWeight: 500 }}>
        {label}
      </Label>
      {required ? (
        <span style={{ color: "var(--neg)", fontSize: 13.5 }}>*</span>
      ) : null}
    </div>
  )
}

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
      <FieldLabelRow htmlFor={name} label={label} required={required} />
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
        style={CONTROL}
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
  /**
   * For a field the schema holds as a number — `programId` is the one.
   *
   * ProgramSelectionStep hand-rolled its own Label + Select + error line
   * rather than use this component, directly above a real FormSelect, and
   * this is why: an option's value is a string, and writing one into
   * `z.number()` fails validation. B204 asked for that sibling folded in, so
   * the conversion lives here once instead of being a second envelope that
   * drifts from this one.
   */
  numeric?: boolean
}

export function FormSelect({
  name,
  label,
  placeholder = "Select...",
  options,
  required,
  className,
  disabled,
  numeric,
}: FormSelectProps) {
  const {
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const held = watch(name) as string | number | undefined
  // A numeric field's 0 is not an answer here — the schema's `min(1)` says so
  // — and neither is undefined, so both render as the placeholder.
  const value = held === undefined || held === null ? "" : String(held)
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
        value={value}
        onChange={(event) =>
          setValue(
            name,
            (numeric
              ? event.target.value === ""
                ? 0
                : Number(event.target.value)
              : event.target.value) as never,
            { shouldValidate: true, shouldDirty: true }
          )
        }
        disabled={disabled}
        aria-invalid={!!error}
        style={CONTROL}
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
/**
 * ONE DRAWN OPTION ROW, shared by both pairs.
 *
 * The treatment is FieldRender.tsx:156-209 — option buttons with a ring and a
 * dot, which is how the registration form draws a single choice. Lifted out of
 * FormRadioPair so the yes/no pair can be the same control with a boolean
 * value instead of a string one, rather than a second copy of the geometry
 * that could drift from it.
 *
 * `role="radiogroup"` and `aria-checked` are added over the drawn markup,
 * which uses bare buttons: a screen reader would otherwise hear a row of
 * unrelated buttons. The same reasoning that kept `aria-invalid` in pass 1 —
 * assistive semantics are not a visual decision.
 */
function RadioOptionRow<T extends string | boolean>({
  label,
  options,
  value,
  disabled,
  onPick,
}: {
  label: string
  options: Array<{ value: T; label: string }>
  value: T | null
  disabled?: boolean
  onPick: (value: T) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      style={{ display: "flex", gap: 8 }}
    >
      {options.map((option) => {
        const on = value === option.value
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onPick(option.value)}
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
  )
}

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
      <RadioOptionRow
        label={label}
        options={options}
        value={value || null}
        disabled={disabled}
        onPick={(picked) =>
          setValue(name, picked as never, {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
      />
    </FieldShell>
  )
}

/**
 * A YES/NO QUESTION — B204 ask 5.
 *
 * These four were switches in a bordered card. The registration form draws no
 * switch at all: `controlKind()`'s comment says a yes/no is drawn as a radio
 * pair, and B204 confirmed all four become one, with no card and the former
 * `description` moved into the drawn help line.
 *
 * STORED AS `boolean | null`, null being unanswered, which is why this is its
 * own component rather than FormRadioPair with two string options: the API has
 * these as `['required', 'boolean']`, so what the form holds should be the
 * boolean it will send rather than a "yes" it has to translate on the way out.
 *
 * No preselection, so an unanswered question draws neither option filled and
 * the schema refuses it with "Choose Yes or No."
 */
interface FormYesNoProps {
  name: FieldName
  label: string
  help?: string
  required?: boolean
  className?: string
  disabled?: boolean
}

const YES_NO = [
  { value: true, label: "Yes" },
  { value: false, label: "No" },
]

export function FormYesNo({
  name,
  label,
  help,
  required,
  className,
  disabled,
}: FormYesNoProps) {
  const {
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<FormDefaultValues>()
  const value = watch(name) as boolean | null | undefined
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
      <RadioOptionRow
        label={label}
        options={YES_NO}
        // `?? null`, never `|| null`: `false` is a real answer and has to stay
        // selected, which `||` would have discarded as unanswered.
        value={value ?? null}
        disabled={disabled}
        onPick={(picked) =>
          setValue(name, picked as never, {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
      />
    </FieldShell>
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
        style={{ ...CONTROL, resize: "vertical" }}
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
        <span className="text-sm font-medium text-muted-foreground">
          Click to upload or drag & drop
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
          <button
            type="button"
            onClick={() => removeFile()}
            className="rounded-full p-1 hover:bg-destructive/10"
          >
            <X className="size-4 text-destructive" />
          </button>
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
              <button
                type="button"
                onClick={() => removeFile(index)}
                className="rounded-full p-1 hover:bg-destructive/10"
              >
                <X className="size-4 text-destructive" />
              </button>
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
