"use client"

import { Modal } from "@/modules/portal/components/Modal"

/**
 * The canvas's one-beat confirm — "one beat more than the harmless act"
 * (Institution Portal.dc.html:419-430, cfm2).
 *
 * A title, a body that says what the click will do, Cancel, and a single
 * coloured button whose label repeats the act rather than saying "Confirm":
 * "Accept — write off ₦500" is a different promise from "OK", and the person
 * clicking it is deciding where somebody's money goes.
 *
 * Built on the portal's shared Modal shell rather than as a second scrim.
 * The shell is the same fixed overlay, the same 20px panel over
 * var(--surface-solid) with var(--shadow-pop), and the same click-outside-to-
 * close with a stopPropagation on the panel; it also brings Escape and the
 * dialog role, which the canvas has no equivalent for. What differs from the
 * drawn cfm2 is the shell's own two numbers — a .45 scrim at z-index 70
 * against the canvas's .55 at 80, and 26/28 of padding against 24/26 — kept
 * so that every portal modal dismisses and layers identically, which is the
 * reason Modal exists (Modal.tsx:7-13). Everything inside the panel is the
 * canvas's.
 *
 * Confirming closes it, as the canvas's cfm2Go does. What follows is the
 * caller's: the row the decision was taken on shows the request in flight and
 * the bell carries the receipt.
 */
export function ConfirmBeat({
  title,
  body,
  label,
  onCancel,
  onConfirm,
}: {
  title: string
  body: string
  /** The act, repeated — never "Confirm". */
  label: string
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Modal onClose={onCancel} width={440} label={title}>
      <div style={{ fontSize: 16, fontWeight: 600 }}>{title}</div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          margin: "8px 0 18px",
          lineHeight: 1.6,
        }}
      >
        {body}
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button
          type="button"
          onClick={onCancel}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "10px 6px",
            cursor: "pointer",
            background: "transparent",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          style={{
            marginLeft: "auto",
            background: "var(--neg)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 500,
            padding: "10px 18px",
            borderRadius: 10,
            cursor: "pointer",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          {label}
        </button>
      </div>
    </Modal>
  )
}
