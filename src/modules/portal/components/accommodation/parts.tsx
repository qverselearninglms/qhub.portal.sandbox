"use client"

import {
  UNAVAILABLE_OUTLINE,
  type Badge,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type { ReactNode } from "react"

/**
 * The pieces the seven accommodation tabs repeat — the card, the KPI strip,
 * the chip row, the status pill, the toggle and the three button treatments.
 *
 * Every number and colour is the canvas's. Each drawn `<div onClick>` becomes
 * a real `<button>` with the UA chrome reset, which the product-wide
 * `clickable-elements` and `focus-ring` scans require; that translation is
 * already ruled and is documented on `ModuleNotEnabled.tsx`.
 */

const RESET = {
  border: "none",
  fontFamily: "inherit",
  textAlign: "left",
} as const

/**
 * The drawn empty row, for the six lists that draw one.
 *
 * ALL SIX ARE LEFT-ALIGNED AT 12.5px over `var(--txt4)`: `acTodoEmpty`,
 * `acApEmpty`, `acReqEmpty`, `acRsEmpty`, `acMtEmpty`, `acPyEmpty`. Three of
 * them used the learn app's shared `TableEmpty` — centred, 13px, `26px 4px` —
 * which is a different empty state from the one Design drew for this module,
 * and it put the three in this module's own tables out of step with the other
 * three. The padding is the only thing that differs between the six, so it is
 * the only prop, and each call site passes the drawn value for its own list.
 */
export function AccEmpty({
  padding,
  children,
}: {
  /** The drawn padding for THIS list — e.g. "18px 4px" for `acApEmpty`. */
  padding: string
  children: ReactNode
}) {
  return (
    <div style={{ fontSize: 12.5, color: "var(--txt4)", padding }}>
      {children}
    </div>
  )
}

/** The drawn card: 20px radius over `var(--card)` with `--shadow-card`. */
export function Card({
  children,
  padded = true,
  bordered = false,
}: {
  children: ReactNode
  padded?: boolean
  bordered?: boolean
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: padded ? "20px 22px" : 4,
        ...(bordered ? { border: "1px solid var(--line-strong)" } : {}),
      }}
    >
      {children}
    </div>
  )
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 15, fontWeight: 600 }}>{children}</div>
}

export function CardSub({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
      {children}
    </div>
  )
}

/** The drawn KPI strip: one card, `auto-fit` tiles, 1px rules between them. */
export function KpiStrip({
  tiles,
  minWidth,
}: {
  tiles: readonly {
    label: string
    value: string
    sub: string
    color?: string
  }[]
  minWidth: number
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        padding: 4,
        boxShadow: "var(--shadow-card)",
        display: "grid",
        gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}px, 1fr))`,
      }}
    >
      {tiles.map((tile) => (
        <div
          key={tile.label}
          style={{ padding: "16px 18px", borderRight: "1px solid var(--line)" }}
        >
          <div
            style={{ fontSize: 12.5, color: "var(--txt3)", marginBottom: 6 }}
          >
            {tile.label}
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              color: tile.color ?? "var(--txt)",
            }}
          >
            {tile.value}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 3 }}>
            {tile.sub}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The drawn chip row (`chip()`, js:236), with its optional mono count. */
export function ChipRow<K extends string>({
  chips,
  onPick,
  marginTop = 14,
  disabled = false,
}: {
  chips: readonly Chip<K>[]
  onPick: (key: K) => void
  marginTop?: number
  /** A chip set the server will not let change — the method chips when locked. */
  disabled?: boolean
}) {
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        flexWrap: "wrap",
        marginTop,
      }}
    >
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          disabled={disabled}
          onClick={() => onPick(c.key)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            fontWeight: c.weight,
            color: c.color,
            background: c.bg,
            border: `1px solid ${c.brd}`,
            padding: "6px 11px",
            borderRadius: 9,
            cursor: disabled ? "default" : "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          {c.label}
          {c.nOn && (
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 10.5,
                color: "var(--txt4)",
              }}
            >
              {c.n}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

/** The drawn status pill: mono 9.5px, .07em, 999px radius. */
export function StatusPill({ badge }: { badge: Badge }) {
  return (
    <span
      style={{
        fontFamily: "'Geist Mono', monospace",
        fontSize: 9.5,
        letterSpacing: ".07em",
        padding: "3px 9px",
        borderRadius: 999,
        color: badge.tone,
        background: badge.bg,
        whiteSpace: "nowrap",
      }}
    >
      {badge.text}
    </span>
  )
}

/** The drawn toggle (`knob()`, js:244). */
export function Toggle({
  on,
  label,
  onToggle,
  ariaLabel,
  disabled = false,
}: {
  on: boolean
  /** Omitted on the rows that draw the label beside the knob, not inside it. */
  label?: string
  onToggle?: () => void
  ariaLabel?: string
  /**
   * A knob this reader may not move — the settings tab's priority groups for
   * someone without `accommodation.manage`, which is the permission `PUT
   * /cycles/{cycle}` itself requires. The groups DO take changes now; this is
   * the one case left, and it used to be the whole tab while no read served
   * the fee map the save needs.
   *
   * It keeps its drawn place and its drawn state (the knob's position IS the
   * row's data) and does not move under the pointer, which is the same choice
   * `ChipRow` already makes for the method chips the server locks. The canvas
   * draws no other treatment for it.
   */
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-pressed={on}
      aria-label={label === undefined ? ariaLabel : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "transparent",
        padding: 0,
        cursor: disabled ? "default" : "pointer",
        ...(label === undefined ? { flex: "0 0 34px" } : { width: "100%" }),
        ...RESET,
      }}
    >
      <span
        style={{
          position: "relative",
          width: 34,
          height: 18,
          flex: "0 0 34px",
          borderRadius: 999,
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
      </span>
      {label !== undefined && (
        <span style={{ fontSize: 13, color: "var(--txt)" }}>{label}</span>
      )}
    </button>
  )
}

/** The accent-outline action (`color: var(--accent)`, `--accent-brd`). */
export function OutlineAccentButton({
  children,
  onClick,
  disabled = false,
}: {
  children: ReactNode
  onClick?: () => void
  /**
   * A drawn control with no endpoint behind it. It keeps its place and dims to
   * `var(--txt4)` — the canvas's own inert treatment, from the pager's spent
   * Prev/Next and the student app's "one at a time" request buttons.
   */
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        fontSize: 12,
        fontWeight: 500,
        color: disabled ? UNAVAILABLE_OUTLINE.color : "var(--accent)",
        border: `1px solid ${disabled ? UNAVAILABLE_OUTLINE.borderColor : "var(--accent-brd)"}`,
        borderRadius: 9,
        padding: "7px 13px",
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
        background: "transparent",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

/** The neutral outline action (`color: var(--txt2)`, `--line-strong`). */
export function OutlineButton({
  children,
  onClick,
  disabled = false,
  tone,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  /** The revoke row's one neg-outlined button (js:525). */
  tone?: "neg"
}) {
  const colour = disabled
    ? UNAVAILABLE_OUTLINE.color
    : tone === "neg"
      ? "var(--neg)"
      : "var(--txt2)"

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        fontSize: 12,
        color: colour,
        border: `1px solid ${
          disabled
            ? UNAVAILABLE_OUTLINE.borderColor
            : tone === "neg"
              ? "var(--neg)"
              : "var(--line-strong)"
        }`,
        borderRadius: 9,
        padding: "7px 13px",
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
        background: "transparent",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

/** The accent primary (`var(--accent)` / `#fff`). */
export function PrimaryButton({
  children,
  onClick,
  disabled = false,
  background,
  color,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  /** `btn()`'s refused treatment, where the canvas computes one. */
  background?: string
  color?: string
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        background: background ?? "var(--accent)",
        color: color ?? "#fff",
        fontSize: 13,
        fontWeight: 500,
        padding: "9px 16px",
        borderRadius: 10,
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
        border: "none",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

/** The drawn text input. */
export function AccInput({
  value,
  onChange,
  placeholder,
  width,
  mono = false,
  readOnly = false,
}: {
  value: string
  onChange?: (value: string) => void
  placeholder?: string
  width?: number | string
  mono?: boolean
  readOnly?: boolean
}) {
  return (
    <input
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
      style={{
        background: "var(--panel)",
        border: "1px solid var(--line-strong)",
        borderRadius: 10,
        padding: "9px 12px",
        fontSize: mono ? 12.5 : 13,
        color: "var(--txt)",
        fontFamily: mono ? "'Geist Mono', monospace" : "Geist, sans-serif",
        // No inline `outline`: the ruled ring — "2px accent outline, 2px
        // offset" (bundle 65 ruling #8) — is declared on .qhub-portal in
        // portal-tokens.css, and an inline outline beats a stylesheet
        // outright. The canvas's `outline:none` is the artefact the portal
        // already stripped from twenty-five controls; this is the same
        // translation, not a visual decision.
        width: width ?? "100%",
        boxSizing: "border-box",
      }}
    />
  )
}

/** The drawn table header row, on the caller's own grid. */
export function TableHead({
  columns,
  headers,
}: {
  columns: string
  headers: readonly string[]
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: columns,
        columnGap: 14,
        padding: "14px 4px 8px",
        borderBottom: "1px solid var(--line-strong)",
        fontSize: 10.5,
        letterSpacing: ".09em",
        color: "var(--txt4)",
        fontWeight: 600,
      }}
    >
      {headers.map((header, i) => (
        <div
          key={`${header}-${i}`}
          style={
            i === headers.length - 1 && header !== ""
              ? { textAlign: "right" }
              : undefined
          }
        >
          {header}
        </div>
      ))}
    </div>
  )
}

/** The mono cell the tables use for a matric, a reference or a code. */
export function Mono({
  children,
  size = 11,
  color = "var(--txt4)",
}: {
  children: ReactNode
  size?: number
  color?: string
}) {
  return (
    <span
      style={{ fontFamily: "'Geist Mono', monospace", fontSize: size, color }}
    >
      {children}
    </span>
  )
}
