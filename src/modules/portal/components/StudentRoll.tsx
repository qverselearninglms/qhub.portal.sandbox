"use client"

import {
  rollFooter,
  rollPages,
  statusTone,
  type LevelChip,
  type RollStudent,
  type RollView,
} from "@/modules/portal/data/students"
import { initialsOf } from "@/modules/portal/seed"
import { useDelayed } from "@/modules/portal/useDelayed"

/**
 * The student roll, lifted from the bundle 25 canvas.
 *
 * The subtitle carries the rule that matters: status is derived from
 * enrolment, never set by hand. Somebody looking at a SUSPENDED row needs to
 * know there is no button here that would change it — the fix is upstream, in
 * the enrolment record.
 *
 * The search box, the level segment and the pager all set `view`, which is the
 * request: the rows handed down are the page the server answered with, already
 * filtered, and `total` is how many students match across the whole roll. The
 * table filters nothing itself — a sweep here would reach only the ten rows in
 * front of it and report an institution's suspended students as none.
 */

const GRID = "150px minmax(0,1.5fr) minmax(0,1.3fr) 90px 110px 110px"

export function StudentRoll({
  students,
  title,
  sub,
  levels,
  total,
  view,
  onView,
  loading = false,
  onImport,
  onMarkTeachingAssistant,
}: {
  /** The page the server answered with, in its order. */
  students: RollStudent[]
  title: string
  sub: string
  /** The registry's levels, so a chip never names one the institution lacks. */
  levels: LevelChip[]
  /** Students matching these filters across the whole roll, as the server counts them. */
  total: number
  view: RollView
  onView: (next: RollView) => void
  loading?: boolean
  /**
   * Open the roll import (IP:388).
   *
   * Withheld rather than disabled when this session cannot import — the
   * canvas draws the control for an admin, and the server gates every verb
   * behind it on `users.manage`, so a session holding neither is not offered
   * a button it would be refused. "My students" never carries it: a lecturer
   * is looking at their own teaching, not the register of record.
   */
  onImport?: () => void
  /**
   * Mark or unmark a postgraduate as a teaching assistant — B126 §8.
   *
   * Withheld rather than disabled when this session cannot grant it, the same
   * way `onImport` is: B126 gives the chip to admins only, and a control a
   * session would be refused is better absent than greyed. A row that is not
   * a postgraduate never carries it either — the endpoint refuses one, so the
   * surface does not offer it.
   */
  onMarkTeachingAssistant?: (matric: string, next: boolean) => void
}) {
  const slowLoad = useDelayed(loading)

  const pages = rollPages(total)
  const rows = students

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 14,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {sub}
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <input
            value={view.query}
            onChange={(e) =>
              // Another search is another set of students; page 3 of the old
              // one is somewhere else entirely in the new.
              onView({ ...view, query: e.target.value, page: 1 })
            }
            placeholder="Search name, matric no…"
            style={{
              width: 230,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              fontSize: 12.5,
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          />

          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {[null, ...levels].map((lv) => {
              const label = lv === null ? "All" : lv.label
              const on =
                lv === null ? view.level === null : view.level?.id === lv.id

              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onView({ ...view, level: lv, page: 1 })}
                  style={{
                    fontSize: 12,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt3)",
                    background: on ? "var(--card)" : "transparent",
                    boxShadow: on ? "var(--shadow-sm)" : "none",
                    padding: "6px 11px",
                    borderRadius: 8,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    border: "none",
                    fontFamily: "inherit",
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {onImport !== undefined && (
            <button
              type="button"
              onClick={onImport}
              style={{
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: "pointer",
                whiteSpace: "nowrap",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Import roll
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 14,
          padding: "8px 4px",
          borderBottom: "1px solid var(--line-strong)",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
          fontWeight: 600,
        }}
      >
        <div>MATRIC NO</div>
        <div>NAME</div>
        <div>PROGRAMME</div>
        <div>LEVEL</div>
        <div>STATUS</div>
        <div>LAST ACTIVE</div>
      </div>

      {rows.map((s) => {
        const [tone, background] = statusTone(s.status)

        return (
          <div
            key={s.matric}
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              columnGap: 14,
              alignItems: "center",
              padding: "11px 4px",
              fontSize: 13,
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div
              className="portal-mono"
              style={{ fontSize: 11.5, color: "var(--txt3)" }}
            >
              {s.matric}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10.5,
                  fontWeight: 600,
                  flex: "0 0 28px",
                }}
              >
                {initialsOf(s.name)}
              </div>
              <div
                style={{
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {s.name}
              </div>
            </div>

            <div
              style={{
                color: "var(--txt2)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {s.prog}
            </div>

            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              {s.level}
            </div>

            <div>
              <span
                className="portal-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "3px 9px",
                  borderRadius: 999,
                  color: tone,
                  background,
                }}
              >
                {s.status}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12.5,
                color: "var(--txt3)",
                minWidth: 0,
              }}
            >
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {s.last}
              </span>

              {/*
                B126 §8's chip: "a Mark TA / ✓ TA chip on postgraduate rows in
                Students (admins only). It toggles the flag for the student's
                programme department, with a toast."

                Only on a postgraduate row, and only where this session can
                grant it — the two conditions are separate because they refuse
                for different reasons, and both are also enforced server-side.
              */}
              {s.postgraduate && onMarkTeachingAssistant !== undefined && (
                <button
                  type="button"
                  aria-pressed={s.teachingAssistant}
                  onClick={() =>
                    onMarkTeachingAssistant(s.matric, !s.teachingAssistant)
                  }
                  style={{
                    font: "inherit",
                    fontSize: 11,
                    padding: "3px 8px",
                    borderRadius: 999,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    border: s.teachingAssistant
                      ? "1px solid var(--accent-brd)"
                      : "1px solid var(--line)",
                    background: s.teachingAssistant
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: s.teachingAssistant
                      ? "var(--accent)"
                      : "var(--txt3)",
                  }}
                >
                  {s.teachingAssistant ? "✓ TA" : "Mark TA"}
                </button>
              )}
            </div>
          </div>
        )
      })}

      {slowLoad && (
        <div
          style={{
            padding: "26px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          Loading…
        </div>
      )}

      {/* Bundle 33's rule: the empty sentence may appear only once the
          response has confirmed emptiness. "No students match these filters"
          during a fetch is a different and wrong statement from "not loaded
          yet". */}
      {!loading && rows.length === 0 && (
        <div
          style={{
            padding: "26px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          No students match these filters.
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          paddingTop: 12,
        }}
      >
        {/* That the full roll paginates server-side is said here, and it is
            the server's count that is said beside it — so the number is the
            size of the institution's roll under these filters, never the size
            of one fetch. */}
        <div style={{ fontSize: 12, color: "var(--txt4)" }}>
          {rollFooter(view.page, total)}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <PageButton
            enabled={view.page > 1}
            onClick={() => onView({ ...view, page: view.page - 1 })}
            label="Prev"
          />
          <PageButton
            enabled={view.page < pages}
            onClick={() => onView({ ...view, page: view.page + 1 })}
            label="Next"
          />
        </div>
      </div>
    </div>
  )
}

function PageButton({
  enabled,
  onClick,
  label,
}: {
  enabled: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={onClick}
      style={{
        fontSize: 12.5,
        fontWeight: 500,
        padding: "7px 14px",
        borderRadius: 9,
        border: "1px solid var(--line-strong)",
        cursor: enabled ? "pointer" : "default",
        color: enabled ? "var(--txt2)" : "var(--txt4)",
        background: "transparent",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}
