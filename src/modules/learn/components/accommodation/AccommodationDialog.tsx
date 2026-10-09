"use client"

import { useEscape } from "@/modules/learn/useEscape"

/**
 * The one dialog shell every student accommodation dialog sits in, lifted from
 * the drawn block whose own comment names it: "dialogs (close with Cancel / ✕
 * only)" (SA, the accommodation block).
 *
 * THE SCRIM DOES NOT CLOSE IT, AND THAT IS THE DRAWING RATHER THAN A CHOICE.
 * Every other overlay in this app closes on a backdrop press, and the shared
 * portal `Modal` does too — but the accommodation scrim is drawn with no click
 * handler on it at all, under a comment that says in words which two controls
 * close the thing. Three of these dialogs are the only route to an irreversible
 * act (a repair that reaches the hall office, a request that goes on the
 * office's queue) with a reason the student has typed into them, and a stray
 * press on the dim area behind would throw it away. So the scrim is inert here.
 *
 * ESCAPE STILL CLOSES IT. Q114 (README:663) — "every dismissible overlay takes
 * Escape" — is a repo-wide ruling about reachability rather than a visual
 * decision, and every learn overlay already honours it. "Cancel / ✕ only" is
 * read as being about the SCRIM, which is what it is drawn next to; a dialog
 * that ignored the key people press without deciding to would be a regression
 * against a ruling this app has already applied five times. Noted rather than
 * assumed: it is the one place this shell departs from a literal reading of the
 * drawn comment, and it is in the slice report.
 *
 * WIDTH IS 500 for every student dialog — the canvas draws one shell and uses
 * it for all eight. `maxWidth` follows this app's own zoom-aware form rather
 * than the raw `94vw`, as the other four learn overlays do.
 */
export function AccommodationDialog({
  title,
  sub,
  label,
  onClose,
  children,
}: {
  title: string
  /** The 12.5px `var(--txt3)` line under the title. Omitted draws nothing. */
  sub?: string
  /** What the dialog is, for a screen reader. */
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  useEscape(onClose)

  return (
    <div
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
        style={{
          width: 500,
          maxWidth: "calc(94vw / var(--zoom, 1))",
          maxHeight: "calc(88vh / var(--zoom, 1))",
          overflow: "auto",
          background: "var(--surface-solid)",
          borderRadius: 20,
          boxShadow: "var(--shadow-pop)",
          padding: "24px 26px",
          color: "var(--txt)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 17, fontWeight: 600 }}>{title}</div>
            {sub === undefined || sub === "" ? null : (
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt3)",
                  marginTop: 4,
                  lineHeight: 1.55,
                }}
              >
                {sub}
              </div>
            )}
          </div>

          <button
            type="button"
            title="Close"
            aria-label="Close"
            onClick={onClose}
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              borderStyle: "solid",
              borderWidth: 1,
              borderColor: "var(--line-strong)",
              background: "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "var(--txt3)",
              flex: "0 0 30px",
              font: "inherit",
            }}
          >
            ✕
          </button>
        </div>

        {children}
      </div>
    </div>
  )
}

/**
 * The drawn footer: "Cancel" on the left as a text control, the primary on the
 * right. Present only on the dialogs the canvas gives a `goOn` footer to.
 */
export function DialogFooter({
  goLabel,
  goEnabled,
  goBackground,
  onCancel,
  onGo,
}: {
  goLabel: string
  goEnabled: boolean
  /**
   * The primary's fill. `var(--accent)` for the three resident dialogs and
   * `var(--neg)` for the ones that give something up, as drawn.
   */
  goBackground?: string
  onCancel: () => void
  onGo: () => void
}) {
  return (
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
        onClick={onCancel}
        style={{
          border: 0,
          font: "inherit",
          background: "transparent",
          fontSize: 13,
          color: "var(--txt2)",
          padding: "10px 6px",
          cursor: "pointer",
        }}
      >
        Cancel
      </button>

      <button
        type="button"
        disabled={!goEnabled}
        onClick={onGo}
        style={{
          border: 0,
          font: "inherit",
          marginLeft: "auto",
          background: goEnabled
            ? (goBackground ?? "var(--accent)")
            : "var(--panel)",
          color: goEnabled ? "#fff" : "var(--txt4)",
          fontSize: 13,
          fontWeight: 500,
          padding: "10px 18px",
          borderRadius: 11,
          whiteSpace: "nowrap",
          cursor: goEnabled ? "pointer" : "default",
        }}
      >
        {goLabel}
      </button>
    </div>
  )
}
