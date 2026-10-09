"use client"

/**
 * The three repeated controls in the drawn accommodation surface: the chip, the
 * toggle knob, and the card the whole screen is built out of.
 *
 * Each is the canvas's own geometry and colour, lifted once rather than six
 * times. The only thing added is that they are real `<button>`s with the UA
 * chrome reset — the canvas draws every control as a `<div onClick>`, and this
 * repo's settled translation of that (ModuleNotEnabled, TableStates, bundle
 * 65 #8) is a button, because a keyboard cannot reach a div and nothing in a
 * re-implementation of Enter and Space would be as good as the platform's.
 */

const RESET = {
  border: 0,
  font: "inherit",
  textAlign: "left" as const,
  cursor: "pointer",
}

/** `chip()` (accommodation.js:253), with its optional mono count. */
export function Chip({
  label,
  selected,
  count,
  onSelect,
}: {
  label: string
  selected: boolean
  /** Omitted draws no count, which is the canvas's `nOn: false`. */
  count?: number
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      style={{
        ...RESET,
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 12.5,
        fontWeight: selected ? 600 : 500,
        color: selected ? "var(--accent)" : "var(--txt2)",
        background: selected ? "var(--accent-soft)" : "var(--panel)",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: selected ? "var(--accent-brd)" : "var(--line-strong)",
        padding: "7px 12px",
        borderRadius: 10,
        whiteSpace: "nowrap",
      }}
    >
      {label}
      {count === undefined ? null : (
        <span
          style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: 10.5,
            color: "var(--txt4)",
          }}
        >
          {count}
        </span>
      )}
    </button>
  )
}

/**
 * `knob(on)` (accommodation.js:260) — the 34×18 switch.
 *
 * The label is the caller's, because the canvas draws it beside the knob at a
 * different size and colour in each of the three places it uses one.
 */
export function Toggle({
  on,
  label,
  onToggle,
}: {
  on: boolean
  /** Read to a screen reader; the visible copy sits beside the knob. */
  label: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      style={{
        ...RESET,
        position: "relative",
        width: 34,
        height: 18,
        flex: "0 0 34px",
        borderRadius: 999,
        padding: 0,
        background: on ? "var(--accent)" : "var(--line-strong)",
        transition: "background .15s",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: on ? 18 : 2,
          width: 14,
          height: 14,
          borderRadius: 999,
          background: "#fff",
          boxShadow: "0 1px 3px rgba(8,12,18,.3)",
          transition: "left .15s",
        }}
      />
    </button>
  )
}

/**
 * The card every block on this screen sits in: `var(--card)`, a 20px radius,
 * `var(--shadow-card)` and 20px/22px padding.
 *
 * `border` is passed in by the two cards the canvas draws a 1px `var(--warn)`
 * ring around — the offer, and the condition card while it is still asking.
 */
export function AccCard({
  border,
  children,
}: {
  border?: string
  children: React.ReactNode
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
        ...(border === undefined ? {} : { border }),
      }}
    >
      {children}
    </div>
  )
}

/** The mono 9.5px status pill the whole module uses. */
export function StatusPill({
  text,
  color,
  bg,
}: {
  text: string
  color: string
  bg: string
}) {
  return (
    <span
      style={{
        fontFamily: "'Geist Mono', monospace",
        fontSize: 9.5,
        letterSpacing: ".07em",
        padding: "3px 9px",
        borderRadius: 999,
        color,
        background: bg,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </span>
  )
}

/**
 * The box a refusal is read in, inside a dialog.
 *
 * GEOMETRY LIFTED, COPY FROM THE SERVER. The drawn pay dialog has exactly this
 * box twice — for a declined payment and for a paused gateway — at
 * `var(--neg-bg)` on a 1px `var(--neg)` edge, an 11px radius, 10px/13px
 * padding, 12.5px on 1.5. The other dialogs need it for the same job: the API
 * refuses an act the student has typed a reason into, and closing the dialog
 * would throw the reason away while saying nothing. The words are always the
 * server's own, never composed here.
 */
export function RefusalBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      style={{
        background: "var(--neg-bg)",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: "var(--neg)",
        borderRadius: 11,
        padding: "10px 13px",
        fontSize: 12.5,
        marginTop: 14,
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  )
}

/** The accent primary: 13px/500, 10px/18px padding, an 11px radius. */
export function PrimaryButton({
  label,
  enabled = true,
  onClick,
}: {
  label: string
  /**
   * The canvas's `btn(ok)`: accent on white when the form is complete, and
   * `var(--panel)` on `var(--txt4)` when it is not. Disabled as well as dim —
   * the drawn handler returns early, so the dim state is genuinely inert.
   */
  enabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={onClick}
      style={{
        ...RESET,
        background: enabled ? "var(--accent)" : "var(--panel)",
        color: enabled ? "#fff" : "var(--txt4)",
        fontSize: 13,
        fontWeight: 500,
        padding: "10px 18px",
        borderRadius: 11,
        whiteSpace: "nowrap",
        cursor: enabled ? "pointer" : "default",
      }}
    >
      {label}
    </button>
  )
}

/** The outline secondary: 12.5px `var(--txt2)` on a `var(--line-strong)` edge. */
export function OutlineButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...RESET,
        background: "transparent",
        fontSize: 12.5,
        color: "var(--txt2)",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: "var(--line-strong)",
        borderRadius: 10,
        padding: "9px 14px",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  )
}
