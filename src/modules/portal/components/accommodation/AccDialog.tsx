"use client"

import { Modal } from "@/modules/portal/components/Modal"
import { StatusPill } from "@/modules/portal/components/accommodation/parts"

import type { Badge } from "@/modules/portal/data/accommodation"
import type { ReactNode } from "react"

/**
 * The accommodation module's one dialog shell — the canvas's own
 * "module dialogs (close with Cancel / ✕ only)" block.
 *
 * Built on `Modal`, the portal's single overlay, rather than as a second
 * scrim: the shell is the same fixed overlay at the same z-index over the same
 * `var(--surface-solid)` panel with `var(--shadow-pop)`, and it brings Escape,
 * the dialog role and the accessible label the canvas has no equivalent for.
 * Its padding is 26/28 against the canvas's 24/26, deliberately, so every
 * portal dialog layers identically — the reason `Modal` exists.
 *
 * DESIGN GAP, REPORTED AND NOT DECIDED HERE: Bundle 75's first line is
 * "drawers close only from their close button", and this markup repeats it in
 * its own comment. `Modal` closes on a scrim click by design. Opting these
 * dialogs out would either change every portal dialog or create the second
 * overlay implementation this slice is told not to introduce, so the shared
 * behaviour stands and the question is escalated.
 *
 * The drawn widths are the canvas's: 640 for the application and by-hand
 * dialogs, 520 for the rest.
 */
export function AccDialog({
  title,
  sub,
  status,
  width,
  onClose,
  children,
  footer,
}: {
  title: string
  sub: string
  /** The application dialog is the only one drawn with a status badge. */
  status?: Badge
  width: 520 | 640
  onClose: () => void
  children: ReactNode
  footer?: {
    label: string
    onGo: () => void
    enabled: boolean
    /** The decline dialog's primary is `var(--neg)` when enabled (js:569). */
    tone?: "neg"
  }
}) {
  return (
    <Modal onClose={onClose} width={width} label={title}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 17, fontWeight: 600 }}>{title}</div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              marginTop: 4,
              lineHeight: 1.5,
            }}
          >
            {sub}
          </div>
        </div>
        {status !== undefined && <StatusPill badge={status} />}
        <button
          type="button"
          title="Close"
          onClick={onClose}
          style={{
            width: 30,
            height: 30,
            borderRadius: 9,
            border: "1px solid var(--line-strong)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            color: "var(--txt3)",
            flex: "0 0 30px",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          ✕
        </button>
      </div>

      {children}

      {footer !== undefined && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 20,
          }}
        >
          <button
            type="button"
            onClick={onClose}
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
            disabled={!footer.enabled}
            onClick={footer.onGo}
            style={{
              marginLeft: "auto",
              background: footer.enabled
                ? footer.tone === "neg"
                  ? "var(--neg)"
                  : "var(--accent)"
                : "var(--panel)",
              color: footer.enabled ? "#fff" : "var(--txt4)",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 18px",
              borderRadius: 10,
              cursor: footer.enabled ? "pointer" : "default",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {footer.label}
          </button>
        </div>
      )}
    </Modal>
  )
}

/** The drawn label above a chip set or an input inside a dialog. */
export function DialogLabel({
  children,
  marginTop = 16,
}: {
  children: ReactNode
  marginTop?: number
}) {
  return (
    <div
      style={{
        fontSize: 12,
        color: "var(--txt3)",
        margin: `${marginTop}px 0 7px`,
      }}
    >
      {children}
    </div>
  )
}
