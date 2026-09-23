"use client"

import { useState } from "react"

import {
  MONTHS_SHORT,
  addDays,
  fmtDay,
  fmtDayYear,
  isoDay,
  todayWat,
  weekdayOf,
} from "@/lib/datetime"

/**
 * The console's date-range picker, lifted from the draft (rgOpenFlag,
 * MI:3869-3917).
 *
 * One modal for every surface that filters by date — the drawer's tickets,
 * invoices and audit events (README 103-106) — because three calendars drawn
 * three times drift apart, and a range picked in one of them would stop
 * meaning the same thing as a range picked in another.
 *
 * Days are held as ISO days and compared as strings. Every day the console
 * shows is the Lagos day (README bundle 63, ruling 8), so the picker never
 * reads a browser-local date part: the whole grid is built by walking ISO
 * days from the first of the month.
 */

/** A picked range: two ISO days, both ends inside it. */
export type DateRange = { from: string; to: string }

/** Which list the range is being picked for — the scope line names it. */
export type RangeTarget = "tix" | "inv" | "audit" | "gaudit"

/**
 * The line under the title, per target (rgScope, MI:7214).
 *
 * `gaudit` is the fleet log (README "### 10. Audit log (`view: \"gaudit\"`)"),
 * which bundle 67 ruling 30 gives the same range picker. Its line cannot be
 * the drawer's — an estate-wide log is not "this tenant's" — and the ruling
 * names the control without writing a line for it, so the sentence is the
 * shipped frame with the surface's own shipped title in it ("Platform audit
 * log", the panel's h1) rather than a new sentence.
 */
export const RANGE_SCOPES: Record<RangeTarget, string> = {
  tix: "Applies to this tenant's tickets",
  inv: "Applies to this tenant's invoices",
  audit: "Applies to this tenant's audit events",
  gaudit: "Applies to the platform audit log",
}

/** Monday first, as the draft draws the week (rgMonth, MI:5050). */
const DOWS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const

/** Six weeks, so every month draws the same height (MI:5035). */
const CELLS = 42

/**
 * The chip's label: the picked range, or the word for no range at all
 * (rangeUI, MI:5011).
 *
 * Day first — "26 Aug – 3 Sep" — rather than the draft's "Aug 26 – Sep 3",
 * because every date the console shows is written day first (bundle 63,
 * ruling 8) and a filter chip is not an exception.
 */
export function rangeLabel(range: DateRange | null): string {
  return range === null
    ? "Custom range"
    : fmtDay(range.from) + " – " + fmtDay(range.to)
}

/** Whether a day falls inside a range. No range takes everything (MI:5005). */
export function inDateRange(day: string, range: DateRange | null): boolean {
  if (range === null) return true

  return day !== "" && day >= range.from && day <= range.to
}

/**
 * Whether Apply may run: two days, in order (rgReady, MI:5021).
 *
 * A half-picked range is the state the picker spends most of its time in —
 * one click in — so Apply is drawn disabled rather than left to fail.
 */
export function rangeReady(from: string, to: string): boolean {
  return from !== "" && to !== "" && from <= to
}

/**
 * What a click on a day makes of the draft (rgPick, MI:5025-5029).
 *
 * The first click starts a range, the second ends it, and a second click
 * before the first swaps them rather than refusing — picking the end of a
 * range before its start is how people read a calendar backwards, not a
 * mistake to be corrected at them.
 */
export function pickDay(
  from: string,
  to: string,
  picked: string
): { from: string; to: string } {
  if (from === "" || to !== "") return { from: picked, to: "" }

  if (picked < from) return { from: picked, to: from }

  return { from, to: picked }
}

/** A month as a serial, so the two panes are one number apart. */
export function monthSerial(iso: string): number {
  return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
}

/** One day in the grid, already told what it is in the picked range. */
export type DayCell = {
  day: string
  /** The date, no leading zero, as the draft prints it. */
  n: string
  inMonth: boolean
  /** An end of the range: the filled accent circle. */
  isEnd: boolean
  /** Inside the band between the two ends. */
  banded: boolean
  /** Which end of the band it closes, for the band's rounded corner. */
  bandEdge: "start" | "end" | null
  isToday: boolean
}

/**
 * One month of the calendar (rgMonth, MI:5030-5052).
 *
 * Walked as ISO days from the first of the month back over the leading
 * weekday gap, so the grid never reads a Date part in the browser's zone.
 */
export function monthGrid(
  serial: number,
  from: string,
  to: string,
  today: string
): { label: string; dows: readonly string[]; cells: DayCell[] } {
  const year = Math.floor(serial / 12)
  const month = serial - year * 12
  const first = isoDay(year, month, 1)
  const startOff = (weekdayOf(first) + 6) % 7
  // A single day is an end, not a band: the draft only bands a real span.
  const hasRange = from !== "" && to !== "" && to > from
  const cells: DayCell[] = []

  for (let i = 0; i < CELLS; i += 1) {
    const day = addDays(first, i - startOff)
    const isEnd = (from !== "" && day === from) || (to !== "" && day === to)

    cells.push({
      day,
      n: String(Number(day.slice(8, 10))),
      inMonth: day.slice(0, 7) === first.slice(0, 7),
      isEnd,
      banded: hasRange && day >= from && day <= to,
      bandEdge:
        hasRange && day === from
          ? "start"
          : hasRange && day === to
            ? "end"
            : null,
      isToday: day === today,
    })
  }

  return {
    label: MONTHS_SHORT[month] + " " + year,
    dows: DOWS,
    cells,
  }
}

/** The band's corner, rounded only where the band ends (MI:5046). */
function bandRadius(cell: DayCell): string {
  if (cell.bandEdge === "start") return "16px 0 0 16px"
  if (cell.bandEdge === "end") return "0 16px 16px 0"

  return "0"
}

/**
 * The filter chip the modal opens from (rangeUI, MI:5009-5019).
 *
 * Accent while a range is on, with the ✕ that clears it beside — a filter
 * you cannot see is on is a filter you cannot turn off.
 */
export function DateRangeChip({
  range,
  onOpen,
  onClear,
}: {
  range: DateRange | null
  onOpen: () => void
  onClear: () => void
}) {
  const on = range !== null

  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <button
        type="button"
        onClick={onOpen}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 11.5,
          fontWeight: 500,
          color: on ? "var(--accent)" : "var(--txt3)",
          border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
          background: on ? "var(--accent-soft)" : "transparent",
          padding: "5px 11px",
          borderRadius: 999,
          cursor: "pointer",
          whiteSpace: "nowrap",
          fontFamily: "inherit",
        }}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="4" y="6" width="16" height="14" rx="2" />
          <path d="M4 10h16M8 4v4M16 4v4" />
        </svg>
        {rangeLabel(range)}
      </button>

      {on && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear date range"
          style={{
            fontSize: 12,
            color: "var(--txt4)",
            padding: "4px 7px",
            cursor: "pointer",
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          ✕
        </button>
      )}
    </div>
  )
}

/**
 * The picker itself: two months side by side, the band between the ends, a
 * Today shortcut, and Apply gated on a whole range.
 *
 * Cancel leaves the list's filter exactly as it was — the draft edits a draft
 * of the range, never the range the list is filtered by, so a half-picked
 * range never reaches the table behind the modal.
 */
export function DateRangeModal({
  target,
  value,
  onCancel,
  onApply,
}: {
  target: RangeTarget
  value: DateRange | null
  onCancel: () => void
  onApply: (range: DateRange) => void
}) {
  const today = todayWat()
  const [draft, setDraft] = useState<{ from: string; to: string }>(
    () => value ?? { from: "", to: "" }
  )
  // Opened on the month the range starts in, or on this one (MI:5017).
  const [serial, setSerial] = useState(() =>
    monthSerial(value === null ? today : value.from)
  )

  const ready = rangeReady(draft.from, draft.to)
  const months = [
    monthGrid(serial, draft.from, draft.to, today),
    monthGrid(serial + 1, draft.from, draft.to, today),
  ]

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <button
        type="button"
        aria-label="Cancel"
        onClick={onCancel}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
          border: "none",
          padding: 0,
          cursor: "default",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filter by date range"
        style={{
          position: "relative",
          width: 566,
          maxWidth: "calc(100vw / var(--zoom) - 32px)",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
          fontFamily: "var(--font-geist), Geist, 'Helvetica Neue', sans-serif",
        }}
      >
        <div
          style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.01em" }}
        >
          Filter by date range
        </div>

        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          {RANGE_SCOPES[target]}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 22,
            marginTop: 16,
          }}
        >
          {months.map((month) => (
            <div key={month.label} style={{ width: 250 }}>
              {/* Both panes carry both arrows, as drawn: whichever one the
                  pointer is already over moves the pair. */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "28px 1fr 28px",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <Step
                  label="Previous month"
                  d="M14.5 6l-6 6 6 6"
                  onClick={() => setSerial(serial - 1)}
                />

                <div
                  style={{
                    textAlign: "center",
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  {month.label}
                </div>

                <Step
                  label="Next month"
                  d="M9.5 6l6 6-6 6"
                  onClick={() => setSerial(serial + 1)}
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, 1fr)",
                  marginBottom: 4,
                }}
              >
                {month.dows.map((dow) => (
                  <div
                    key={dow}
                    style={{
                      textAlign: "center",
                      fontSize: 10.5,
                      letterSpacing: ".03em",
                      color: "var(--txt4)",
                      padding: "4px 0",
                    }}
                  >
                    {dow}
                  </div>
                ))}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, 1fr)",
                  rowGap: 2,
                }}
              >
                {month.cells.map((cell) => (
                  <button
                    key={cell.day}
                    type="button"
                    aria-label={fmtDayYear(cell.day)}
                    aria-pressed={cell.isEnd}
                    onClick={() =>
                      setDraft(pickDay(draft.from, draft.to, cell.day))
                    }
                    style={{
                      height: 32,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: cell.banded
                        ? "var(--accent-soft)"
                        : "transparent",
                      borderRadius: bandRadius(cell),
                      cursor: "pointer",
                      border: "none",
                      padding: 0,
                      fontFamily: "inherit",
                    }}
                  >
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        boxSizing: "border-box",
                        borderRadius: 999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12.5,
                        background: cell.isEnd
                          ? "var(--accent)"
                          : "transparent",
                        color: cell.isEnd
                          ? "#fff"
                          : cell.inMonth
                            ? "var(--txt)"
                            : "var(--txt4)",
                        fontWeight: cell.isEnd ? 600 : 400,
                        border:
                          !cell.isEnd && cell.isToday
                            ? "1px solid var(--line-strong)"
                            : "none",
                      }}
                    >
                      {cell.n}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 18,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setDraft({ from: today, to: "" })
              setSerial(monthSerial(today))
            }}
            style={{
              border: "1px solid var(--line-strong)",
              color: "var(--txt2)",
              background: "transparent",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 13px",
              borderRadius: 10,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Today
          </button>

          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Picked iso={draft.from} placeholder="Start date" />
            <div style={{ color: "var(--txt4)" }}>{"–"}</div>
            <Picked iso={draft.to} placeholder="End date" />
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 16,
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            style={{
              border: "1px solid var(--line-strong)",
              color: "var(--txt2)",
              background: "transparent",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 14px",
              borderRadius: 10,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              if (ready) onApply({ from: draft.from, to: draft.to })
            }}
            style={{
              background: ready ? "var(--accent)" : "var(--line-strong)",
              color: ready ? "#fff" : "var(--txt4)",
              border: "none",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 16px",
              borderRadius: 10,
              cursor: ready ? "pointer" : "default",
              fontFamily: "inherit",
            }}
          >
            Apply range
          </button>
        </div>
      </div>
    </div>
  )
}

/** A month arrow. */
function Step({
  label,
  d,
  onClick,
}: {
  label: string
  d: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        color: "var(--txt3)",
        border: "none",
        background: "transparent",
        padding: 0,
        fontFamily: "inherit",
      }}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={d} />
      </svg>
    </button>
  )
}

/** One end of the range, read back in the console's day-first form. */
function Picked({ iso, placeholder }: { iso: string; placeholder: string }) {
  const picked = iso !== ""

  return (
    <div
      style={{
        border: "1px solid var(--line-strong)",
        borderRadius: 10,
        padding: "8px 13px",
        fontSize: 12.5,
        color: picked ? "var(--txt)" : "var(--txt4)",
        minWidth: 96,
        textAlign: "center",
        whiteSpace: "nowrap",
      }}
    >
      {picked ? fmtDayYear(iso) : placeholder}
    </div>
  )
}
