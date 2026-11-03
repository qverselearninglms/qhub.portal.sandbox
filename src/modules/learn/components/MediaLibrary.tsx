"use client"

import { useState } from "react"

import { emptyShelfLine } from "@/modules/learn/data/shelf"
import { KIND_ICON, KIND_TONE, type ContentKind } from "@/modules/learn/types"

/**
 * Everything delivered to this student's level, lifted from the bundle 25
 * canvas.
 *
 * Resume state is carried per item — "watched to 48:20", "page 21 of 34" —
 * because the question somebody opens this page with is where they got to,
 * not what exists.
 */

export type MediaItem = {
  /**
   * The row's own id, so opening it can ask the server for a link.
   *
   * Never rendered. A playable URL is minted per item at the moment it is
   * opened rather than carried in the listing — the listing is every row the
   * reader can see, and a signed link cannot be recalled once it leaves.
   */
  id: number
  kind: ContentKind
  type: "Video" | "Audio" | "PDF"
  course: string
  title: string
  /** "1h 42m · Dr. F. Adeyemi · Week 6" */
  meta: string
  /** Where you got to: "watched to 48:20", "not started", "page 12 of 12". */
  progress: string
  when: string
}

const TYPES = ["All", "Video", "Audio", "PDF"] as const

/**
 * The course filter's "no filter" option. Named because `emptyShelfLine` has
 * to know whether the view is narrowed, and comparing against a loose literal
 * in two places is how the two drift.
 */
export const ALL_COURSES = "All courses"

export function MediaLibrary({
  items,
  courses,
  onOpen,
  reason = null,
  rung = null,
}: {
  items: MediaItem[]
  courses: string[]
  /**
   * Why the read came back empty, when the reason is the student's rung —
   * B160 §6's `LEVEL_NOT_MAPPED`. Optional, and null everywhere it does not
   * apply: the per-course shelf passes neither, because its emptiness is
   * about that course rather than about the student's level.
   */
  reason?: string | null
  /** The student's rung, for §6's sentence. From `/auth/me`'s `student.level.name`. */
  rung?: string | null
  /**
   * Open one item. The rows were inert until bundle 54 drew the affordance —
   * the header has always said "opening an item is logged", and this is what
   * finally makes that sentence true.
   */
  onOpen: (item: MediaItem) => void
}) {
  const [course, setCourse] = useState(ALL_COURSES)
  const [type, setType] = useState<(typeof TYPES)[number]>("All")
  const [grid, setGrid] = useState(false)

  const shown = items.filter(
    (m) =>
      (course === ALL_COURSES || m.course === course) &&
      (type === "All" || m.type === type)
  )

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
          gap: 12,
          marginBottom: 14,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Media library</div>
          {/* That opening an item is logged is said here rather than
              discovered — it is a fact about being watched, and the person
              being watched should be the one told. */}
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Everything delivered to your level — video, audio and documents ·
            opening an item is logged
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
          <select
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            style={{
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              fontSize: 12.5,
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          >
            {[ALL_COURSES, ...courses].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div style={{ display: "flex", gap: 6 }}>
            {TYPES.map((t) => {
              const on = type === t

              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "7px 12px",
                    borderRadius: 9,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    color: on ? "var(--accent)" : "var(--txt3)",
                    background: on ? "var(--accent-soft)" : "transparent",
                    border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
                  }}
                >
                  {t}
                </button>
              )
            })}
          </div>

          <div
            style={{
              display: "flex",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              overflow: "hidden",
            }}
          >
            <ViewButton on={!grid} onClick={() => setGrid(false)} label="List">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </ViewButton>
            <ViewButton
              on={grid}
              onClick={() => setGrid(true)}
              label="Grid"
              bordered
            >
              <rect x="4" y="4" width="6.5" height="6.5" />
              <rect x="13.5" y="4" width="6.5" height="6.5" />
              <rect x="4" y="13.5" width="6.5" height="6.5" />
              <rect x="13.5" y="13.5" width="6.5" height="6.5" />
            </ViewButton>
          </div>
        </div>
      </div>

      {/* A student's shelf fills as their lecturers publish, so an empty one
          is an ordinary early-term state rather than a fault — unless the
          read said otherwise, which `emptyShelfLine` decides. The sentence is
          composed there rather than here because this component has no test
          file and that module does. */}
      {shown.length === 0 && (
        <div
          style={{
            padding: "30px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          {emptyShelfLine({
            reason,
            rung,
            narrowedTo: course === ALL_COURSES ? null : course,
            anyItems: items.length > 0,
          })}
        </div>
      )}

      {!grid &&
        shown.map((m) => {
          const [tileBg, tileTone] = KIND_TONE[m.kind]

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onOpen(m)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 13,
                padding: "12px 0",
                borderBottom: "1px solid var(--line)",
                // A borderless row, not a chrome button: the canvas draws a
                // row, and a <button> is what makes it reachable by keyboard.
                width: "100%",
                background: "transparent",
                border: "none",
                borderBottomStyle: "solid",
                textAlign: "left",
                font: "inherit",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <Tile background={tileBg} stroke={tileTone} kind={m.kind} />

              <div style={{ minWidth: 0, flex: 1 }}>
                {/* Plain text: the canvas gives the media title no click target — no
                      onClick, no cursor. It was a button here, which announced an action
                      to assistive tech that never existed. */}

                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: "var(--accent)",
                  }}
                >
                  {m.title}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                  }}
                >
                  {m.meta}
                </div>
              </div>

              <div
                className="learn-mono"
                style={{ fontSize: 11, color: "var(--txt4)" }}
              >
                {m.course}
              </div>
              <div style={{ fontSize: 11.5, color: tileTone, width: 54 }}>
                {m.type}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt3)", width: 130 }}>
                {m.progress}
              </div>
              <div style={{ fontSize: 11, color: "var(--txt4)", width: 54 }}>
                {m.when}
              </div>
            </button>
          )
        })}

      {grid && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 14,
          }}
        >
          {shown.map((m) => {
            const [tileBg, tileTone] = KIND_TONE[m.kind]

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpen(m)}
                style={{
                  border: "1px solid var(--line)",
                  borderRadius: 14,
                  overflow: "hidden",
                  // The card as drawn, made reachable: no chrome, no padding
                  // of its own, the same borders.
                  padding: 0,
                  background: "transparent",
                  textAlign: "left",
                  font: "inherit",
                  color: "inherit",
                  cursor: "pointer",
                  display: "block",
                  width: "100%",
                }}
              >
                <div
                  style={{
                    height: 96,
                    background: tileBg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg
                    width="26"
                    height="26"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={tileTone}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={KIND_ICON[m.kind]} />
                  </svg>
                </div>
                <div style={{ padding: "11px 13px" }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 500,
                      color: "var(--accent)",
                    }}
                  >
                    {m.title}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 3,
                    }}
                  >
                    {/* Parts drop with their separators. `progress` is empty
                      on every row — nothing records what a student has
                      watched — and a bare "CSC 201 · " would read as a
                      value that failed to load. */}
                    {[m.course, m.progress].filter((x) => x !== "").join(" · ")}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Tile({
  background,
  stroke,
  kind,
}: {
  background: string
  stroke: string
  kind: ContentKind
}) {
  return (
    <div
      style={{
        width: 34,
        height: 34,
        borderRadius: 10,
        background,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "0 0 34px",
      }}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke={stroke}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={KIND_ICON[kind]} />
      </svg>
    </div>
  )
}

function ViewButton({
  on,
  onClick,
  label,
  bordered,
  children,
}: {
  on: boolean
  onClick: () => void
  label: string
  bordered?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 12,
        fontWeight: 500,
        padding: "7px 12px",
        cursor: "pointer",
        fontFamily: "inherit",
        border: "none",
        borderLeft:
          bordered === true ? "1px solid var(--line-strong)" : undefined,
        color: on ? "var(--accent)" : "var(--txt3)",
        background: on ? "var(--accent-soft)" : "transparent",
      }}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      >
        {children}
      </svg>
      {label}
    </button>
  )
}
