"use client"

import { useState } from "react"

import { Modal } from "@/modules/portal/components/Modal"
import {
  calDays,
  calLabel,
  monNext,
  monPrev,
} from "@/modules/portal/data/calendar"
import { liveTime, scheduleWhen, timeChips } from "@/modules/portal/data/live"

/**
 * Scheduling a live class, lifted from the bundle 25 canvas.
 *
 * The subtitle says what the button sets in motion before it is pressed: the
 * class appears on the students' list, the room opens in Qverse when the
 * lecturer enters it, and attendance comes from the room's own register. The
 * button promises no notification until one is actually sent — the list
 * appearance is the only thing this modal says students will see.
 *
 * The date is bundle 36's real control (IP36:1538-1556, README36 Q25): month
 * navigation over the current month and the eleven after it, a Monday-first
 * grid from real Date math, past days muted with no handler. The picked day is
 * held as an ISO day, so it carries its own year up to the page.
 *
 * Today is Lagos's day, and on it an hour that has already gone by in WAT is a
 * disabled chip (README bundle 60) — one that keeps its border, loses its
 * background and drops its text to --txt4, rather than the day cell's plain
 * treatment (README bundle 63).
 */

const LENGTHS = ["30m", "45m", "1h", "2h"]

export function ScheduleLiveClass({
  courses,
  initialCourse = null,
  host,
  onClose,
  onSchedule,
}: {
  courses: string[]
  /**
   * The course this opened on, where it was opened from one — the catalogue's
   * "Schedule live class" is pressed inside a course's own row.
   */
  initialCourse?: string | null
  host: string
  onClose: () => void
  onSchedule: (c: {
    course: string
    title: string
    /** The picked day, "YYYY-MM-DD". */
    dayIso: string
    /** The WAT time chip, "HH:MM". */
    time: string
    /** The day and time as the receipt names them (scheduleWhen). */
    when: string
    dur: string
    host: string
  }) => void
}) {
  const [title, setTitle] = useState("")
  const [course, setCourse] = useState<string | null>(initialCourse)
  // "" until a day is picked, as the canvas's lvDay.
  const [day, setDay] = useState("")
  // Months from the current one, 0..11.
  const [mon, setMon] = useState(0)
  const [time, setTime] = useState<string | null>(null)
  const [dur, setDur] = useState<string | null>(null)

  const ready =
    title.trim().length > 2 &&
    course !== null &&
    day !== "" &&
    liveTime(day, time) !== null &&
    dur !== null

  return (
    <Modal onClose={onClose} width={500} label="Schedule a live class">
      <div style={{ fontSize: 17, fontWeight: 600 }}>Schedule a live class</div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          margin: "4px 0 18px",
        }}
      >
        The room opens in Qverse when you enter it — students see the class on
        their list, and attendance comes from the room’s own register.
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title — e.g. Trees and heaps, live walkthrough"
        style={{ ...FIELD, marginBottom: 12 }}
      />

      <Label>Course</Label>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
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

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.2fr 1fr",
          gap: 16,
          marginBottom: 12,
        }}
      >
        <div>
          <div
            style={{ display: "flex", alignItems: "baseline", marginBottom: 8 }}
          >
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>Date</div>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 8,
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
                  fontSize: 11,
                  color: "var(--txt4)",
                  minWidth: 110,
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
                a past day keeps its cell but its handler does nothing. */}
            {calDays(mon, day, (iso) => {
              setDay(iso)
              // An hour already gone by on the newly picked day is dropped,
              // so the gate below waits for a live one.
              setTime((t) => liveTime(iso, t))
            }).map((d, i) =>
              d.n === "" ? (
                <div key={`pad${i}`} />
              ) : (
                <button
                  key={d.n}
                  type="button"
                  onClick={d.onClick}
                  style={{
                    textAlign: "center",
                    fontSize: 11.5,
                    fontWeight: d.weight,
                    padding: "6px 0",
                    borderRadius: 7,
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
        </div>

        <div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 8 }}>
            Time · WAT
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 6,
            }}
          >
            {timeChips(day, time, (t) => setTime(t)).map((c) => (
              <button
                key={c.label}
                type="button"
                disabled={c.disabled}
                onClick={c.onClick}
                className="portal-mono"
                style={{
                  fontSize: 11.5,
                  fontWeight: 500,
                  padding: "8px 0",
                  textAlign: "center",
                  borderRadius: 9,
                  cursor: c.cursor,
                  color: c.color,
                  background: c.bg,
                  border: `1px solid ${c.brd}`,
                  fontFamily: "inherit",
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Label>Length</Label>
      <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
        {LENGTHS.map((d) => (
          <Chip
            key={d}
            label={d}
            active={dur === d}
            onClick={() => setDur(d)}
          />
        ))}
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
            // The hour can pass while the modal sits open; it is dropped
            // like one passed over by picking today.
            if (liveTime(day, time) === null) {
              setTime(null)
              return
            }
            onSchedule({
              course: course!,
              title: title.trim(),
              dayIso: day,
              time: time!,
              when: scheduleWhen(day, time!),
              dur: dur!,
              host,
            })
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
          Schedule class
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
      }}
    >
      {label}
    </button>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 6 }}>
      {children}
    </div>
  )
}

/** ‹ and › either side of the month (IP36:1543, IP36:1545). */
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
