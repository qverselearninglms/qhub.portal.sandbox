"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

/**
 * One confirm dialog for the whole console.
 *
 * Product rule 3: every consequential action takes one more beat than a
 * harmless one, and the dialog states what happens, to whom, and whether it
 * can be undone. Having one shared dialog rather than a confirmation invented
 * per button is what makes that rule hold — an inline "are you sure?" written
 * at each call site drifts in wording and eventually gets skipped.
 */
export type ConfirmRequest = {
  title: string
  /** Says what happens, to whom, and whether it is reversible. */
  body: string
  /** The affirmative label. Names the act: "Suspend", not "OK". */
  label: string
  /** Red treatment for anything destructive or hard to reverse. */
  danger?: boolean
  /**
   * Open with CANCEL focused instead of the affirmative — B144 §G9.
   *
   * OPT-IN PER REQUEST, AND DELIBERATELY NOT THE DEFAULT. This is the one
   * dialog for the whole console — announcements cancel, offboarding erase,
   * suspend, the storage quota — and flipping the default would silently
   * re-focus every one of them. §G9 rules it for the delete-draft confirm;
   * nothing else has asked.
   *
   * What it changes is what ENTER MEANS. The note on the affirmative button
   * states the normal contract out loud — "In every other confirm the
   * affirmative button holds focus, so Enter means 'do it'" — and on a delete
   * that cannot be undone, an operator who presses Enter to dismiss a dialog
   * they have not finished reading should not have deleted a programme.
   */
  focusCancel?: boolean
  /**
   * The one value a confirm is allowed to collect.
   *
   * For the rare operation that carries one: the storage quota is set in the
   * dialog that explains what a quota does, not in a row beside it. The
   * dialog reports keystrokes through `onChange` rather than in its answer,
   * so the boolean contract every other caller depends on is untouched.
   */
  field?: ConfirmField
}

export type ConfirmField = {
  /** Accessible name. The dialog draws no visible label above the input. */
  label: string
  /** Drawn after the input, e.g. "GB". */
  unit?: string
  /** Drawn under the input, for what an empty value means. */
  hint?: string
  /** Drawn inside the empty input, for a field whose prompt is a question. */
  placeholder?: string
  /** What the input starts at — usually the value in force today. */
  initial: string
  /** A number input rather than text. */
  numeric?: boolean
  /** A textarea rather than a one-line input, for a field that holds prose. */
  multiline?: boolean
  /**
   * When the value is good enough to act on.
   *
   * Without it the affirmative is always live, which is every caller that
   * existed before this: a quota confirm means "clear it" when it is empty,
   * so an empty field is still an answer. A caller that supplies it is saying
   * the opposite — that the value IS the action (an offboarding reason is the
   * only record of why an institution was erased), and the affirmative stays
   * out of reach, and ignores Enter, until this says yes.
   */
  ready?: (value: string) => boolean
  /** Every keystroke, so the caller can read the value once it answers. */
  onChange: (value: string) => void
}

/**
 * Whether the affirmative is reachable at the value typed so far.
 *
 * Exported because it is the enforcement point: a field that declares itself
 * `ready` only above some floor is relying on this and nothing else to hold
 * the button shut, and that has to be provable in a suite with no DOM in it.
 * A field that declares no floor — and every field written before this one —
 * is always ready, so an empty quota still means "clear it".
 */
export function affirmativeReady(
  field: ConfirmField | undefined,
  value: string
): boolean {
  return field?.ready === undefined || field.ready(value)
}

/**
 * No `outline: "none"` in here.
 *
 * It used to sit under the border, which left the field with nothing to show
 * for focus at all — and this is a field the affirmative is waiting on, so a
 * keyboard arriving at it has to be able to see that it has. The ruled ring —
 * "2px accent outline, 2px offset — the product-wide rule; buttons are real
 * buttons to a keyboard" (bundle 65 ruling #8, README:1418-1419) — is a
 * stylesheet rule scoped to `.qhub-console` in platform-tokens.css, and the
 * dialog below carries that class, so the ring lands here on its own. An
 * inline `outline` would beat it outright; the defeat is deleted rather than
 * out-specified.
 */
const fieldInput: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "9px 13px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
}

/**
 * Exported because it renders on its own: a dialog that carries a value has
 * to be provable in a suite with no DOM in it.
 */
export function ConfirmFieldRow({
  field,
  onSubmit,
}: {
  field: ConfirmField
  onSubmit: () => void
}) {
  const [value, setValue] = useState(field.initial)

  const change = (next: string) => {
    setValue(next)
    field.onChange(next)
  }

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {field.multiline === true ? (
          <textarea
            autoFocus
            rows={3}
            value={value}
            aria-label={field.label}
            placeholder={field.placeholder}
            onChange={(e) => change(e.target.value)}
            // No Enter-submits here: in a field that holds prose, Enter is a
            // new line. The affirmative button is the only way out.
            style={{ ...fieldInput, resize: "vertical" }}
          />
        ) : (
          <input
            type={field.numeric === true ? "number" : "text"}
            autoFocus
            value={value}
            aria-label={field.label}
            placeholder={field.placeholder}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              // In every other confirm the affirmative button holds focus, so
              // Enter means "do it". Here the input holds it, and Enter has to
              // keep meaning the same thing.
              if (e.key === "Enter") onSubmit()
            }}
            style={fieldInput}
          />
        )}
        {field.unit !== undefined && (
          <div style={{ fontSize: 12, color: "var(--txt3)" }}>{field.unit}</div>
        )}
      </div>

      {field.hint !== undefined && (
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
          {field.hint}
        </div>
      )}
    </div>
  )
}

type ConfirmFn = (request: ConfirmRequest) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext)

  if (!confirm) {
    throw new Error("useConfirm must be used inside ConfirmProvider.")
  }

  return confirm
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)
  // The field owns its own text; this is the provider's copy of it, and it
  // exists for one reason: `ready` below is weighed out here, beside the
  // affirmative it holds shut.
  const [fieldValue, setFieldValue] = useState("")
  const resolver = useRef<((value: boolean) => void) | null>(null)

  const confirm = useCallback<ConfirmFn>((next) => {
    setRequest(next)
    setFieldValue(next.field?.initial ?? "")

    return new Promise<boolean>((resolve) => {
      resolver.current = resolve
    })
  }, [])

  const settle = useCallback((value: boolean) => {
    resolver.current?.(value)
    resolver.current = null
    setRequest(null)
  }, [])

  // Escape cancels. A modal that traps somebody is its own kind of bug.
  useEffect(() => {
    if (!request) return

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") settle(false)
    }

    document.addEventListener("keydown", onKey)

    return () => document.removeEventListener("keydown", onKey)
  }, [request, settle])

  const value = useMemo(() => confirm, [confirm])

  const field = request?.field

  /* B144 §G9's opt-in, read here beside `field` because both decide focus. */
  const focusCancel = request?.focusCancel === true
  const ready = affirmativeReady(field, fieldValue)

  return (
    <ConfirmContext.Provider value={value}>
      {children}

      {request && (
        // Carries `qhub-console` because this renders as a SIBLING of the
        // console, not inside it — the provider wraps the shell. Without the
        // class it inherits neither the design tokens (so --surface-solid and
        // every colour below resolve to nothing) nor the zoom, and the dialog
        // comes out unpainted and at the wrong scale.
        <div
          className="qhub-console qhub-zoomed"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 400,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/*
            The scrim is a click-catcher, and `tabIndex={-1}` keeps it out of
            the tab order.

            It is a <button> so that clicking outside can cancel without a
            handler on a <div>, not because it is a control anybody operates.
            Now that the ring lands on everything focusable in the console
            (platform-tokens.css), leaving it tabbable would put a 2px accent
            outline around the whole viewport as the first stop inside a
            dialog, ahead of the two real buttons. Nothing is lost: cancelling
            from the keyboard is Escape (above) or the Cancel button below, and
            the label stays for anyone reading the dialog with a screen reader.
          */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Cancel"
            onClick={() => settle(false)}
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(8,12,18,.5)",
              border: "none",
              padding: 0,
              cursor: "default",
            }}
          />

          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={request.title}
            style={{
              position: "relative",
              width: 460,
              maxWidth: "calc(100vw / var(--zoom) - 32px)",
              background: "var(--surface-solid)",
              border: "1px solid var(--line-strong)",
              borderRadius: 18,
              boxShadow: "0 30px 80px rgba(8,12,18,.4)",
              padding: 24,
              color: "var(--txt)",
              fontFamily:
                "var(--font-geist), Geist, 'Helvetica Neue', sans-serif",
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                letterSpacing: "-0.015em",
              }}
            >
              {request.title}
            </div>

            <div
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                lineHeight: 1.6,
                marginTop: 10,
              }}
            >
              {request.body}
            </div>

            {field !== undefined && (
              <ConfirmFieldRow
                key={request.title}
                field={{
                  ...field,
                  onChange: (next) => {
                    setFieldValue(next)
                    field.onChange(next)
                  },
                }}
                onSubmit={() => {
                  if (ready) settle(true)
                }}
              />
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 20,
              }}
            >
              <button
                type="button"
                onClick={() => settle(false)}
                style={{
                  border: "1px solid var(--line-strong)",
                  borderRadius: 10,
                  background: "transparent",
                  color: "var(--txt2)",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "9px 16px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
                autoFocus={focusCancel && field === undefined}
              >
                Cancel
              </button>

              <button
                type="button"
                autoFocus={!focusCancel && field === undefined}
                disabled={!ready}
                onClick={() => {
                  if (ready) settle(true)
                }}
                style={{
                  // Unarmed is the treatment the console already uses for an
                  // affirmative that is not reachable yet — the offboarding
                  // tracker's erase button, on this same surface.
                  background: !ready
                    ? "var(--line-strong)"
                    : request.danger
                      ? "var(--neg)"
                      : "var(--accent)",
                  color: ready ? "#fff" : "var(--txt4)",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "9px 18px",
                  borderRadius: 10,
                  border: "none",
                  cursor: ready ? "pointer" : "default",
                  fontFamily: "inherit",
                }}
              >
                {request.label}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
