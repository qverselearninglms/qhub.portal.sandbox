"use client"

import { useFormContext, type FieldError } from "react-hook-form"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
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
function FieldShell({
  name,
  label,
  required,
  className,
  error,
  children,
}: {
  name: FieldName
  label: string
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

  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-lg border p-4",
        className
      )}
    >
      <div className="space-y-0.5">
        <Label htmlFor={name} className="text-base font-medium">
          {label}
        </Label>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      <Switch
        id={name}
        checked={value ?? false}
        onCheckedChange={(checked) =>
          setValue(name, checked as never, {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
        disabled={disabled}
      />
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
        style={{ ...CONTROL, resize: "vertical" }}
        {...register(name)}
      />
    </FieldShell>
  )
}

// ─── FormFileUpload ──────────────────────────────────────────────────────────
interface FormFileUploadProps {
  name: FieldName
  label: string
  accept?: string
  required?: boolean
  className?: string
  disabled?: boolean
  multiple?: boolean
}

export function FormFileUpload({
  name,
  label,
  accept = "image/*,.pdf,.doc,.docx",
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
          Max 5MB • Images, PDF, DOC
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
