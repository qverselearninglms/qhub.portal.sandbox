"use client"

import { type RefObject, useEffect, useRef } from "react"

import type { Confirm } from "@/modules/registration-form/components/confirm-dialog"

/**
 * THE BUILDER'S CONFIRM DIALOG — B113.1, canvas `:396-408`.
 *
 * ONLY CANCEL OR THE VERB CLOSES IT. Clicking the overlay does nothing,
 * which is B46 carried into this surface: only the close control closes. A
 * destructive dialog is exactly where a stray click outside must not count
 * as an answer — and dismissing it as "cancel" would be the kinder of the
 * two wrong readings, but it is still a guess at what somebody meant.
 *
 * ESC IS CANCEL, which B113.1 marks verify-in-lift. It is wired here and
 * tested: a modal you cannot leave from the keyboard is a trap, and Cancel
 * is the safe direction for Esc to mean.
 *
 * FOCUS MOVES IN, IS TRAPPED, AND COMES BACK (B113.2 §3). It lands on Cancel
 * — "Enter on arrival is safe. Keep it." — then Tab cycles Cancel → verb →
 * Cancel and Shift+Tab reverses, so a keyboard user cannot tab out of a modal
 * into the page it is covering. On close the focus returns to the control that
 * opened it, which is the field's Delete or the step's Remove.
 *
 * TWO CONTROLS IS THE WHOLE TRAP, which is why it is a key handler rather than
 * a sentinel-node arrangement: with exactly Cancel and the verb inside, the
 * cycle is "the other one", and the component knows both refs.
 */
export function ConfirmDialog({
  confirm,
  onCancel,
  onConfirm,
  returnFocusTo,
}: {
  /** The dialog is open when this is set, and closed when it is null. */
  confirm: Confirm | null
  onCancel: () => void
  onConfirm: () => void
  /**
   * The control that opened it, to give focus back to (B113.2 §3).
   *
   * PASSED IN AND NOT INFERRED, which is the whole point of the prop. Reading
   * `document.activeElement` on open looks equivalent and is not: clicking a
   * button does not focus it in Safari, and does not focus it in jsdom
   * either, so the captured "opener" would have been `body` — and the focus
   * would have gone nowhere, silently, in exactly the browsers it mattered
   * in. The caller is the only thing that knows which control it was.
   */
  returnFocusTo?: RefObject<HTMLElement | null>
}) {
  const cancel = useRef<HTMLButtonElement | null>(null)
  const verb = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (confirm === null) {
      return
    }

    cancel.current?.focus()

    /*
     * THE OPENER IS CAPTURED HERE, not read in the cleanup. eslint's
     * `exhaustive-deps` is right to warn about the latter and the reason is
     * not hypothetical: the cleanup runs after the dialog has closed, by
     * which time a re-render could have pointed that ref at a different
     * field's button — and focus would land on the wrong control.
     */
    const opener = returnFocusTo?.current ?? null

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        onCancel()

        return
      }

      if (event.key !== "Tab") {
        return
      }

      /*
       * THE NEXT CONTROL IS "THE OTHER ONE", and `shiftKey` does not enter
       * into it: with exactly two controls in the cycle, forward from Cancel
       * and backward from Cancel both land on the verb. Branching on it would
       * be two arms no test could tell apart — B113.2 §3 asks for Tab to loop
       * and Shift+Tab to reverse, and in a two-element cycle those are the
       * same move.
       *
       * PREVENTING THE DEFAULT IS WHAT KEEPS FOCUS IN. Without it the
       * browser's own Tab runs as well as this handler, so focus moves twice
       * — once to the other control and once onward, into the page the
       * dialog is covering.
       *
       * AND THIS LINE IS NOT VERIFIABLE IN jsdom, which is recorded rather
       * than papered over: jsdom does not implement sequential focus
       * navigation, so Tab moves nothing by default and removing
       * `preventDefault` reddens no test. The explicit `focus()` below does
       * all the observable work in the harness. A mutant that deletes this
       * survives for that reason and not because the line is idle — it wants
       * a real browser to check, which is on the list of what this module
       * still owes a browser pass.
       */
      const next =
        document.activeElement === cancel.current
          ? verb.current
          : cancel.current

      event.preventDefault()
      next?.focus()
    }

    window.addEventListener("keydown", onKey)

    return () => {
      window.removeEventListener("keydown", onKey)

      /*
       * BACK TO THE CONTROL THAT OPENED IT (B113.2 §3). The cleanup runs on
       * close and on unmount, and the opener may be gone by then — a field
       * deleted by the verb takes its own Delete button with it.
       *
       * `isConnected` IS BELT AND BRACES, and measured as such: `focus()` on
       * a detached node is already a no-op in both the browser and jsdom, so
       * a mutant removing this guard is EQUIVALENT rather than surviving —
       * there is no input where the two differ. It stays because it says what
       * the branch is for, and because "a detached node is a silent no-op" is
       * a platform behaviour rather than a guarantee this file should lean
       * on.
       */
      if (opener !== null && opener.isConnected) {
        opener.focus()
      }
    }
  }, [confirm, onCancel, returnFocusTo])

  if (confirm === null) {
    return null
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: "rgba(10,14,20,.42)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        style={{
          width: "100%",
          maxWidth: 400,
          background: "var(--surface-solid)",
          color: "var(--txt)",
          borderRadius: 18,
          boxShadow: "var(--shadow-pop)",
          padding: "20px 22px 18px",
        }}
      >
        <div
          id="confirm-title"
          style={{
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            lineHeight: 1.35,
          }}
        >
          {confirm.title}
        </div>
        <div
          id="confirm-body"
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            marginTop: 6,
            lineHeight: 1.55,
          }}
        >
          {confirm.body}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 18,
          }}
        >
          <button
            ref={cancel}
            type="button"
            onClick={onCancel}
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "9px 14px",
              background: "none",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Cancel
          </button>
          <button
            ref={verb}
            type="button"
            onClick={onConfirm}
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: "#fff",
              background: "var(--neg)",
              borderRadius: 10,
              padding: "9px 14px",
              border: "none",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {confirm.verb}
          </button>
        </div>
      </div>
    </div>
  )
}
