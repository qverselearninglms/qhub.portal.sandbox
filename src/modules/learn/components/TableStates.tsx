"use client"

/**
 * What a table shows when it has no rows to show — because it is still
 * fetching, because the fetch failed, or because there is genuinely nothing.
 *
 * Lifted from the bundle 45 canvas. The rule that matters is that these are
 * three different things and must never be confused: a failed request that
 * renders the empty state tells the reader they have no grades, which is a
 * different and false claim.
 */

/**
 * Exactly three skeleton rows, on the caller's own grid so the block reads as
 * rows of the table it is standing in for rather than as a grey slab.
 *
 * The widths stagger down the text column — 70, 85, 55 — because without
 * motion that is the only thing that makes three identical bars read as text
 * still arriving.
 */
export function TableSkeleton({
  columns,
  textColumn = 1,
}: {
  /** The table's own grid-template-columns, so the bars line up under it. */
  columns: string
  /** Which column staggers. Zero-based. */
  textColumn?: number
}) {
  const stagger = ["70%", "85%", "55%"]
  const count = columns.trim().split(/\s+(?![^(]*\))/).length

  return (
    <>
      {stagger.map((width, row) => (
        <div
          key={row}
          style={{
            display: "grid",
            gridTemplateColumns: columns,
            columnGap: 12,
            alignItems: "center",
            padding: "14px 4px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          {Array.from({ length: count }, (_, col) => (
            <div
              key={col}
              style={{
                height: 12,
                borderRadius: 6,
                background: "var(--panel)",
                width:
                  col === textColumn
                    ? width
                    : col === count - 1
                      ? "70%"
                      : undefined,
              }}
            />
          ))}
        </div>
      ))}
    </>
  )
}

/**
 * The body failed. Replaces the rows and nothing else — never the header, never
 * the subtitle, and never the empty state.
 */
export function TableError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      style={{
        padding: "26px 4px",
        textAlign: "center",
        fontSize: 13,
        color: "var(--txt4)",
      }}
    >
      We couldn&apos;t load this just now —{" "}
      <span
        onClick={onRetry}
        style={{
          color: "var(--accent)",
          fontWeight: 500,
          cursor: "pointer",
        }}
      >
        try again
      </span>
    </div>
  )
}

/** Nothing to show, and the fetch succeeded. The copy says why, in words. */
export function TableEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: "26px 4px",
        textAlign: "center",
        fontSize: 13,
        color: "var(--txt4)",
      }}
    >
      {children}
    </div>
  )
}

/**
 * Progress that nothing has measured.
 *
 * Design's rule (Q99), one sentence: dashed means not yet measured, and it is
 * NEVER a number. Zero is a measurement; per-student progress does not exist
 * yet, so the shape says so instead of a figure standing in for it.
 */
export function UnmeasuredRing() {
  return (
    <span
      aria-label="progress not measured yet"
      style={{
        marginLeft: "auto",
        width: 14,
        height: 14,
        borderRadius: 999,
        border: "1.5px dashed var(--line-strong)",
        flex: "0 0 14px",
      }}
    />
  )
}

/** The 44×4 bar's unmeasured form: a dashed track with no fill. */
export function UnmeasuredTrack() {
  return (
    <div
      style={{
        width: 44,
        height: 4,
        borderRadius: 999,
        border: "1px dashed var(--line-strong)",
      }}
    />
  )
}
