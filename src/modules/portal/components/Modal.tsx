"use client"

import { useEscape } from "@/modules/learn/useEscape"

import type { ReactNode } from "react"

/**
 * The keyboard half of a dialog panel's stopPropagation click.
 *
 * README:1419 (bundle 65 #8, second clause): "buttons are real buttons to a
 * keyboard." Every portal dialog is a scrim that closes on a click wrapped
 * round a panel that swallows the click, so a press inside the dialog never
 * dismisses it. The panel is that propagation guard, not a control: nothing
 * here activates anything, and keyboard activation inside the dialog was
 * already covered without it — Enter or Space on one of the panel's own
 * native <button>s makes the browser synthesise a click, and the click is
 * exactly what the existing onClick swallows. What this adds is the forward
 * symmetry: if an ancestor ever grows a keydown handler, the panel stops
 * Enter and Space the same way it already stops the click, rather than the
 * two input paths quietly diverging. It also keeps the panel out of the
 * product-wide scan's "role but no key handler" tier.
 *
 * Enter and Space only, and stopPropagation only. Escape has to keep
 * travelling to the document, which is where useEscape listens and how the
 * dialog closes; and preventDefault here would eat the space bar inside the
 * dialog's own textareas and buttons.
 */
export function panelKeyDown(e: {
  key: string
  stopPropagation: () => void
}): void {
  if (e.key === "Enter" || e.key === " ") e.stopPropagation()
}

/**
 * The portal's modal shell, from the bundle 25 canvas.
 *
 * Every modal in the canvas repeats the same scrim, the same panel and the
 * same click-outside-to-close with a stopPropagation on the panel. That is one
 * component, not eight copies — and it means a fix to the dismissal behaviour
 * lands everywhere at once.
 */
export function Modal({
  onClose,
  width,
  label,
  children,
}: {
  onClose: () => void
  width: number
  /** Names the dialog for screen readers; the canvas has no equivalent. */
  label: string
  children: ReactNode
}) {
  // Q114, once for every portal modal that uses this: they all take Escape
  // because they all share this shell.
  useEscape(onClose)

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(10,14,20,.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        role="dialog"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={panelKeyDown}
        style={{
          width,
          maxWidth: "calc(94vw / var(--zoom, 1))",
          maxHeight: "calc(90vh / var(--zoom, 1))",
          overflowY: "auto",
          background: "var(--surface-solid)",
          borderRadius: 20,
          boxShadow: "var(--shadow-pop)",
          padding: "26px 28px",
          color: "var(--txt)",
        }}
      >
        {children}
      </div>
    </div>
  )
}
