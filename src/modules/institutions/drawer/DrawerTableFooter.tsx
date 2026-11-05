"use client"

import type { TableFooterProps } from "@/modules/platform-shared/TableFooter"

/**
 * The paging footer under a table INSIDE the institution drawer.
 *
 * A SECOND FOOTER RATHER THAN A CHANGE TO THE SHARED ONE. The drawer draws
 * this footer tighter and smaller than the console draws its own, and both
 * drawings are in the same canvas:
 *
 *   console (MI:654, :727, :915, :1689, :2154, :2245, :2352)
 *     padding:14px 24px · font-size:12.5px · buttons padding:6px 12px,
 *     border-radius:9px · page label font-size:12px
 *
 *   drawer  (MI:2865 students, MI:2924 lecturers — byte-identical)
 *     padding:11px 22px · font-size:12px   · buttons padding:5px 11px,
 *     border-radius:8px · page label font-size:11.5px
 *
 * `platform-shared/TableFooter` is the first of those, and two of its four
 * consumers are console surfaces. Editing its constants in place would
 * un-lift seven drawn footers to fix two drawer panes, so the drawer's
 * drawing lands here and the console's stays where it is.
 *
 * THE "Rows:" CONTROL IS UNDRAWN HERE AND SHIPS ANYWAY. The drawn drawer
 * footer has no size picker — only a page label and the two buttons. D-41
 * (bundle 12) rules that every console table offers 8 / 16 / 32, and
 * `PeopleTab.test.ts` pins it; removing it to match the drawing would fight
 * that decision and redden a guard. So it is carried, and carried at the
 * treatment the canvas itself gives it: `pager()` (MI:6009-6012) derives
 * `sizes` once for the console tables and the drawer tables alike —
 * `font-weight:600` and `var(--accent)` for the current size, `400` and
 * `var(--txt4)` for the others — so this is the canvas's own derivation
 * rather than a treatment invented for an undrawn control. Its position and
 * the rule beside it come from the console footer, which is the only place
 * the canvas draws this control at all.
 *
 * The props are the shared footer's exactly, so a caller swaps one for the
 * other without touching the `{...footer}` it already spreads.
 */
export function DrawerTableFooter({
  summary,
  label,
  canPrev,
  canNext,
  prev,
  next,
  size,
  sizes,
  setSize,
}: TableFooterProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "11px 22px",
        borderTop: "1px solid var(--line2)",
        fontSize: 12,
        color: "var(--txt3)",
      }}
    >
      <div>{summary}</div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>Rows:</div>

        {sizes.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setSize(n)}
            style={{
              fontSize: 12,
              fontWeight: n === size ? 600 : 400,
              color: n === size ? "var(--accent)" : "var(--txt4)",
              padding: "4px 6px",
              cursor: "pointer",
              border: "none",
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            {n}
          </button>
        ))}

        <div style={{ width: 1, height: 16, background: "var(--divider)" }} />

        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>{label}</div>

        {/* Greyed rather than hidden at the ends, as the console footer is and
            for the same reason: a control that disappears moves everything
            beside it, and the row jumps as you page. The two colours are the
            canvas's own (MI:6007-6008). */}
        <button
          type="button"
          onClick={prev}
          disabled={!canPrev}
          style={{
            padding: "5px 11px",
            borderRadius: 8,
            background: "var(--panel)",
            border: "none",
            fontSize: 12,
            fontFamily: "inherit",
            cursor: canPrev ? "pointer" : "default",
            color: canPrev ? "var(--txt2)" : "var(--txt4)",
          }}
        >
          Previous
        </button>
        <button
          type="button"
          onClick={next}
          disabled={!canNext}
          style={{
            padding: "5px 11px",
            borderRadius: 8,
            background: "var(--panel)",
            border: "none",
            fontSize: 12,
            fontFamily: "inherit",
            cursor: canNext ? "pointer" : "default",
            color: canNext ? "var(--txt2)" : "var(--txt4)",
          }}
        >
          Next
        </button>
      </div>
    </div>
  )
}
