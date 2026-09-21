"use client"

import { useState } from "react"

import { Modal } from "@/modules/portal/components/Modal"
import { calLabel, monNext, monPrev } from "@/modules/portal/data/calendar"
import {
  closingDays,
  composerReady,
  dueNote,
  gradingNote,
  openedReceipt,
  pickGrading,
} from "@/modules/portal/data/discussions"

/**
 * Starting a discussion, lifted from the bundle 25 canvas.
 *
 * Grading is a choice made here, before anyone posts, because it changes what
 * the discussion is: a graded one needs a closing date to grade against and
 * waits for it, while an ungraded one may stay open-ended (D11). Deciding that
 * afterwards would move the goalposts on students who have already written.
 *
 * The date note counts the window from today rather than showing a bare date,
 * since "5 Sep" and "5 days" answer different questions.
 *
 * The date is bundle 36's real control (IP36:1591-1606, README36 Q25): month
 * navigation over the current month and the eleven after it, a Monday-first
 * grid from real Date math, past days muted with no handler. The picked day is
 * held as an ISO day, so it carries its own year up to the page, where it
 * becomes 23:59 WAT.
 *
 * The MO–SU header row is the live-class schedule modal's own
 * (IP37:1594-1596): bundle 60 rules its absence here an omission, not a
 * choice. Today is Lagos's day.
 *
 * Ungraded, the calendar is inert (README bundle 63, ruling 6; IP39:2484-2490):
 * every day takes the past-day treatment and the note under the grid says there
 * is no closing date, where the B63-6 drawing puts that sentence. The "Closes
 * on" label stays as drawn (IP39:1639). ‹ and › stay live, as the canvas keeps
 * them.
 */

export function StartDiscussion({
  courses,
  initialCourse = null,
  onClose,
  onStart,
}: {
  courses: string[]
  /**
   * The course this opened on, where it was opened from one — the catalogue's
   * "Start discussion" is pressed inside a course's own row.
   */
  initialCourse?: string | null
  onClose: () => void
  /**
   * The fields the lecturer chose, not a whole Discussion.
   *
   * It used to hand up a fabricated one — a title, "0 posts", "0% involved"
   * and an empty post list — which the page pushed into state. The thread is
   * the server's now, so this passes what was typed and the page posts it.
   */
  onStart: (
    input: {
      title: string
      course: string
      prompt: string
      isGraded: boolean
      points: number | null
      /**
       * The picked day, "YYYY-MM-DD". Converted by the caller. Null on an
       * ungraded discussion left open-ended.
       */
      due: string | null
    },
    notice: string
  ) => void
}) {
  const [title, setTitle] = useState("")
  const [prompt, setPrompt] = useState("")
  const [course, setCourse] = useState<string | null>(initialCourse)
  const [due, setDue] = useState<string | null>(null)
  // Months from the current one, 0..11.
  const [mon, setMon] = useState(0)
  const [graded, setGraded] = useState("Ungraded")
  const [pts, setPts] = useState(10)

  const isGraded = graded === "Graded"
  const ready = composerReady({
    title,
    prompt,
    course,
    graded: isGraded,
    due,
  })

  return (
    <Modal onClose={onClose} width={520} label="Start a discussion">
      <div style={{ fontSize: 17, fontWeight: 600 }}>Start a discussion</div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          margin: "4px 0 18px",
        }}
      >
        Students post under their real names · score posts from the thread and
        release marks when you&apos;re done — students see them on the thread.
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title"
        style={{ ...FIELD, marginBottom: 10 }}
      />
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="The prompt — what should they argue, compare or explain?"
        rows={3}
        style={{ ...FIELD, resize: "vertical", marginBottom: 12 }}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 14,
          marginBottom: 12,
        }}
      >
        <div>
          <Label>Course</Label>
          <div style={{ display: "flex", gap: 6 }}>
            {courses.map((c) => (
              <Chip
                key={c}
                label={c}
                mono
                active={course === c}
                onClick={() => setCourse(c)}
              />
            ))}
          </div>
        </div>

        <div>
          <div
            style={{ display: "flex", alignItems: "baseline", marginBottom: 6 }}
          >
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>Closes on</div>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 7,
              }}
            >
              <button
                type="button"
                onClick={() => setMon((m) => monPrev(m))}
                style={MON_NAV}
              >
                ‹
              </button>
              <div
                className="portal-mono"
                style={{
                  fontSize: 10,
                  color: "var(--txt4)",
                  minWidth: 100,
                  textAlign: "center",
                }}
              >
                {calLabel(mon)}
              </div>
              <button
                type="button"
                onClick={() => setMon((m) => monNext(m))}
                style={MON_NAV}
              >
                ›
              </button>
            </div>
          </div>

          <div
            className="portal-mono"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 2,
              fontSize: 9.5,
              color: "var(--txt4)",
              textAlign: "center",
              marginBottom: 4,
            }}
          >
            {["MO", "TU", "WE", "TH", "FR", "SA", "SU"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 2,
            }}
          >
            {/* Monday-first padding cells are drawn blank and take no press;
                a past day keeps its cell but its handler does nothing, and
                so does every day while the discussion is ungraded. */}
            {closingDays(isGraded, mon, due, (iso) => setDue(iso)).map(
              (d, i) =>
                d.n === "" ? (
                  <div key={`pad${i}`} />
                ) : (
                  <button
                    key={d.n}
                    type="button"
                    onClick={d.onClick}
                    style={{
                      textAlign: "center",
                      fontSize: 11,
                      fontWeight: d.weight,
                      padding: "5px 0",
                      borderRadius: 6,
                      cursor: d.cursor,
                      color: d.color,
                      background: d.bg,
                      border: "none",
                      fontFamily: "inherit",
                    }}
                  >
                    {d.n}
                  </button>
                )
            )}
          </div>

          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 6 }}>
            {dueNote(isGraded, due)}
          </div>
        </div>
      </div>

      <Label>Grading</Label>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        {["Ungraded", "Graded"].map((g) => (
          <Chip
            key={g}
            label={g}
            active={graded === g}
            onClick={() => {
              // Ungraded clears the closing date (Q30, IP36:2420).
              const next = pickGrading(g, due)

              setGraded(next.graded)
              setDue(next.due)
            }}
          />
        ))}
        {/* The points chips only exist once grading is on — an unreachable
            points choice beside "Ungraded" would read as a contradiction. */}
        {isGraded &&
          [5, 10, 20].map((p) => (
            <Chip
              key={p}
              label={`${p} pts`}
              active={pts === p}
              onClick={() => setPts(p)}
            />
          ))}
      </div>

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginBottom: 16 }}>
        {gradingNote(isGraded, pts, due)}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "10px 6px",
            cursor: "pointer",
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (!ready) return

            onStart(
              {
                title: title.trim(),
                course: course!,
                prompt: prompt.trim(),
                isGraded,
                points: isGraded ? pts : null,
                due,
              },
              openedReceipt(title.trim(), course!, isGraded, pts, due)
            )
          }}
          style={{
            marginLeft: "auto",
            background: ready ? "var(--accent)" : "var(--line-strong)",
            color: ready ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 20px",
            borderRadius: 11,
            cursor: ready ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Open discussion
        </button>
      </div>
    </Modal>
  )
}

function Chip({
  label,
  active,
  onClick,
  mono,
}: {
  label: string
  active: boolean
  onClick: () => void
  mono?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={mono === true ? "portal-mono" : undefined}
      style={{
        fontSize: mono === true ? 11.5 : 12,
        fontWeight: 500,
        padding: "7px 12px",
        borderRadius: 9,
        cursor: "pointer",
        color: active ? "var(--accent)" : "var(--txt2)",
        background: active ? "var(--accent-soft)" : "transparent",
        border: `1px solid ${
          active ? "var(--accent-brd)" : "var(--line-strong)"
        }`,
        fontFamily: "inherit",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  )
}

/** ‹ and › either side of the month (IP36:1595, IP36:1597). */
const MON_NAV: React.CSSProperties = {
  cursor: "pointer",
  color: "var(--txt3)",
  padding: "0 4px",
  border: "none",
  background: "transparent",
  // The canvas's glyphs are divs and inherit the row's type; a button does
  // not unless told to.
  font: "inherit",
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 6 }}>
      {children}
    </div>
  )
}

const FIELD: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
  outline: "none",
}
