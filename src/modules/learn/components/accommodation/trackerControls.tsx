"use client"

/**
 * The two controls this bucket adds to the module's primitives: the borderless
 * `var(--neg)` text button the canvas draws for the two acts that give
 * something up — "Withdraw application" (SA:1355) and "Give up my bed"
 * (SA:1398) — and the dim outline a drawn control with no endpoint keeps its
 * place in.
 *
 * ITS OWN FILE RATHER THAN A LINE IN `controls.tsx`, which is the resident
 * state's shipped primitives file and is beside two sibling lifts. Same
 * geometry in both drawn places — 12.5px, `var(--neg)`, 9px/6px padding, no
 * edge and no fill — so it is lifted once.
 *
 * A REAL BUTTON WITH THE UA CHROME RESET, which is this repo's settled reading
 * of the canvas's `<div onClick>` (ModuleNotEnabled, TableStates, bundle 65
 * #8): a keyboard cannot reach a div, and a borderless `<button>` that keeps
 * the browser's own border, background and font is not the drawn control.
 */
export function DangerTextButton({
  label,
  enabled = true,
  onClick,
}: {
  label: string
  /**
   * False keeps the control in its place and refuses the press, which is the
   * repo's rule for a drawn control with no endpoint behind it rather than
   * hiding it or faking a success.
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
        border: 0,
        font: "inherit",
        textAlign: "left",
        background: "transparent",
        fontSize: 12.5,
        color: enabled ? "var(--neg)" : "var(--txt4)",
        padding: "9px 6px",
        cursor: enabled ? "pointer" : "default",
      }}
    >
      {label}
    </button>
  )
}

/**
 * `OutlineButton`'s geometry in the dim treatment, for a drawn outline control
 * with nothing behind it.
 *
 * THE RULE IT SERVES, NOT A NEW LOOK. The repo's settled handling of a drawn
 * control whose endpoint does not exist is to keep its place, keep its label and
 * refuse the press rather than hide it or stub a success — and the two colours
 * are the staff rail's own `UNAVAILABLE_OUTLINE` (`var(--txt4)` on
 * `var(--line-strong)`), which is what "Add hall" has worn since that lift. The
 * values are repeated rather than imported because a learn component importing
 * a portal data module is the one thing `myAccommodationApi`'s docblock argues
 * against: the member shell must not be able to address a staff path at all.
 */
export function RefusedOutlineButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      disabled
      style={{
        border: 0,
        font: "inherit",
        textAlign: "left",
        background: "transparent",
        fontSize: 12.5,
        color: "var(--txt4)",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: "var(--line-strong)",
        borderRadius: 10,
        padding: "9px 14px",
        whiteSpace: "nowrap",
        cursor: "default",
      }}
    >
      {label}
    </button>
  )
}
