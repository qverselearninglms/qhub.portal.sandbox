"use client"

import { ACC_PAGE_SIZES } from "@/services/accommodationApi"

/**
 * The drawn 8 / 16 / 32 pager (`pager()`, js:237-240; the block repeats
 * verbatim under every paged accommodation table).
 *
 * WHY A NEW CONTROL RATHER THAN THE ROLL'S. The portal's only pager today is
 * `PageButton` inside `Grading.tsx` with `rollFooter`'s "Page n of m": a fixed
 * server page size, a caption and disabled-at-the-ends Prev/Next. This one is
 * a different drawn control — three size chips with the caption "rows per
 * page", and a mono range label — and the API supports exactly these three
 * sizes (`AuthorizesAccommodation::PAGE_SIZES`), snapping anything else to the
 * nearest. Lifted once here and used by all five paged accommodation tables
 * rather than copied five times.
 *
 * `page` is 1-BASED, as `meta.currentPage` is.
 *
 * Every control is a real <button> with the UA chrome reset, which the
 * product-wide `clickable-elements` and `focus-ring` scans require and the
 * canvas's `<div onClick>` does not give.
 */
export function Pager({
  page,
  perPage,
  total,
  onPage,
  onPerPage,
}: {
  page: number
  perPage: number
  total: number
  onPage: (page: number) => void
  onPerPage: (perPage: number) => void
}) {
  const lastPage = Math.max(1, Math.ceil(total / perPage))
  const current = Math.min(Math.max(1, page), lastPage)
  const from = (current - 1) * perPage + 1
  const to = Math.min(total, current * perPage)

  const label = total > 0 ? `${from}–${to} of ${total}` : "0 of 0"

  const hasPrev = current > 1
  const hasNext = current < lastPage

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        marginTop: 12,
        fontSize: 12,
        color: "var(--txt3)",
        flexWrap: "wrap",
      }}
    >
      <div
        style={{
          display: "flex",
          background: "var(--panel)",
          borderRadius: 9,
          padding: 2,
        }}
      >
        {ACC_PAGE_SIZES.map((size) => {
          const on = size === perPage

          return (
            <button
              key={size}
              type="button"
              onClick={() => onPerPage(size)}
              style={{
                padding: "4px 10px",
                borderRadius: 7,
                background: on ? "var(--card)" : "transparent",
                color: on ? "var(--txt)" : "var(--txt3)",
                boxShadow: on ? "var(--shadow-nav)" : "none",
                cursor: "pointer",
                fontSize: 11.5,
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {size}
            </button>
          )
        })}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>rows per page</div>
      <div
        style={{
          marginLeft: "auto",
          fontFamily: "'Geist Mono', monospace",
          fontSize: 11.5,
        }}
      >
        {label}
      </div>
      <button
        type="button"
        disabled={!hasPrev}
        onClick={() => onPage(current - 1)}
        style={{
          color: hasPrev ? "var(--txt2)" : "var(--txt4)",
          cursor: hasPrev ? "pointer" : "default",
          padding: "4px 8px",
          background: "transparent",
          border: "none",
          font: "inherit",
        }}
      >
        ‹ Prev
      </button>
      <button
        type="button"
        disabled={!hasNext}
        onClick={() => onPage(current + 1)}
        style={{
          color: hasNext ? "var(--txt2)" : "var(--txt4)",
          cursor: hasNext ? "pointer" : "default",
          padding: "4px 8px",
          background: "transparent",
          border: "none",
          font: "inherit",
        }}
      >
        Next ›
      </button>
    </div>
  )
}
