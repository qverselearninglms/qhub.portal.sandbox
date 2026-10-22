"use client"

import { useEffect, useRef } from "react"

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
 * FOCUS MOVES IN AND THE VERB IS NOT WHAT IT LANDS ON. The dialog takes
 * focus so a keyboard user is inside it rather than still on the button that
 * opened it, and it lands on Cancel — pressing Enter on arrival must not
 * delete anything.
 */
export function ConfirmDialog({
  confirm,
  onCancel,
  onConfirm,
}: {
  /** The dialog is open when this is set, and closed when it is null. */
  confirm: Confirm | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const cancel = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (confirm === null) {
      return
    }

    cancel.current?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        onCancel()
      }
    }

    window.addEventListener("keydown", onKey)

    return () => window.removeEventListener("keydown", onKey)
  }, [confirm, onCancel])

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
