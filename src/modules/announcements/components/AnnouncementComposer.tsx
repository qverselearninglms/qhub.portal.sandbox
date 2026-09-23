"use client"

import { useState } from "react"

import {
  MONTHS_SHORT,
  addDays,
  clockWat,
  fmtDayYear,
  instantWat,
  isoDay,
  todayWat,
  watDay,
  weekdayOf,
} from "@/lib/datetime"
import {
  AudiencePicker,
  estateTenants,
  largestTenants,
  reachOf,
  reachText,
  type AudienceChoice,
  type AudienceTenant,
  type Reach,
} from "@/modules/announcements/components/AudiencePicker"
import {
  useAnnouncement,
  useCreateAnnouncement,
  usePublishAnnouncement,
  useScheduleAnnouncement,
  useSendAnnouncementNow,
  useUpdateAnnouncement,
} from "@/modules/announcements/hooks/use-announcements"
import type {
  AnnouncementDraft,
  AnnouncementSeverity,
  AnnouncementType,
  PlatformAnnouncement,
} from "@/modules/announcements/types"
import { useEstateOverview } from "@/modules/platform-observability/hooks/use-observability"

/** The drawn TYPE segment, in the drawn order and words (anTypeSeg, MI:7363). */
export const TYPE_SEGMENT: Array<{ value: AnnouncementType; label: string }> = [
  { value: "GENERAL", label: "General" },
  { value: "MAINTENANCE", label: "Maintenance" },
  { value: "INCIDENT", label: "Incident" },
  { value: "FEATURE", label: "Feature" },
]

/** Instantly, or on a clock (anDelivSeg, MI:7376). */
export type Delivery = "instant" | "scheduled"

export const DELIVERY_SEGMENT: Array<{ value: Delivery; label: string }> = [
  { value: "instant", label: "Send instantly" },
  { value: "scheduled", label: "Schedule" },
]

/** The drawn send times, WAT (anTimes, MI:7383). */
export const SEND_TIMES = [
  "02:00",
  "06:00",
  "09:00",
  "12:00",
  "15:00",
  "18:00",
  "21:00",
] as const

/** The one the composer opens on, as the canvas opens it (MI:7359). */
const DEFAULT_TIME = "09:00"

/** Monday first, as drawn (anCalDows, MI:7379). */
export const DOWS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const

/** Six weeks, so the grid never changes height between months (MI:5139). */
const CELLS = 42

/**
 * How loudly a type is said.
 *
 * The drawn composer has no severity control — TYPE is what an announcement is
 * about, severity is how loudly it is shown — but every institution-side notice
 * takes its tone from severity, so leaving it at the default would show an
 * incident in the calm tone the console draws for General. The mapping is the
 * canvas's own AN tone map read back (MI:5112-5117): incidents are drawn in
 * var(--neg), maintenance in var(--warn), general and feature news in neither.
 */
const SEVERITY_FOR_TYPE: Record<AnnouncementType, AnnouncementSeverity> = {
  GENERAL: "INFO",
  FEATURE: "INFO",
  MAINTENANCE: "WARNING",
  INCIDENT: "CRITICAL",
}

/** A month as a serial, so next/previous is one number away. */
export function monthSerial(iso: string): number {
  return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
}

/** "Sep 2026" — the month over the grid (anCalLabel, MI:7378). */
export function monthLabel(serial: number): string {
  const year = Math.floor(serial / 12)

  return `${MONTHS_SHORT[serial - year * 12]} ${year}`
}

/** One day of the drawn grid (anCells, MI:5138-5148). */
export type CalendarCell = {
  day: string
  /** The date, no leading zero, as the draft prints it. */
  n: string
  inMonth: boolean
  /**
   * A day that has already gone.
   *
   * Drawn dimmed and unclickable: an announcement cannot be scheduled into
   * the past, and the API refuses it ("Pick a time in the future, or publish
   * it now"), so the calendar says so before the refusal does.
   */
  past: boolean
  selected: boolean
}

/**
 * One month of the calendar, Monday first.
 *
 * Walked as ISO days from the first of the month back over the leading weekday
 * gap, so no cell is ever read through the browser's zone — the console is
 * pinned to the Lagos day.
 */
export function monthCells(
  serial: number,
  today: string,
  picked: string
): CalendarCell[] {
  const year = Math.floor(serial / 12)
  const first = isoDay(year, serial - year * 12, 1)
  const startOff = (weekdayOf(first) + 6) % 7
  const cells: CalendarCell[] = []

  for (let i = 0; i < CELLS; i += 1) {
    const day = addDays(first, i - startOff)

    cells.push({
      day,
      n: String(Number(day.slice(8, 10))),
      inMonth: day.slice(0, 7) === first.slice(0, 7),
      past: day < today,
      selected: day === picked,
    })
  }

  return cells
}

/** What the composer holds while it is open. */
export type ComposerState = {
  title: string
  body: string
  type: AnnouncementType
  audience: AudienceChoice
  tenantIds: number[]
  delivery: Delivery
  /** The picked ISO day, empty until one is picked. */
  date: string
  /** A WAT wall clock, "09:00". */
  time: string
}

/**
 * The live footer sentence (anPreview, MI:7387).
 *
 * It states exactly what the button is about to do, in the three shapes the
 * canvas draws: immediately, on a named day and time, or not yet — pick one.
 */
export function previewSentence(state: ComposerState, reach: Reach): string {
  const head = `Will reach ${reachText(state.audience, reach)}`

  if (state.delivery === "instant") return `${head} immediately.`
  if (state.date === "") return `${head} — pick a date.`

  return `${head} on ${fmtDayYear(state.date)} at ${state.time} WAT.`
}

/** The submit button's label, by delivery (anSubmitLabel, MI:7388). */
export function submitLabel(delivery: Delivery): string {
  return delivery === "instant" ? "Send announcement" : "Schedule announcement"
}

/**
 * What the composer would send, or null while it would send nothing.
 *
 * Null is the drawn disabled state (anReady, MI:5134): a title and a body with
 * something in them, an audience that reaches somebody, and — when it is going
 * on a clock — a day and a time that name a real instant.
 */
export function composerPayload(
  state: ComposerState
): { draft: AnnouncementDraft; scheduledFor: string | null } | null {
  const title = state.title.trim()
  const body = state.body.trim()

  if (title.length <= 2 || body.length <= 2) return null
  if (state.audience === "SELECTED" && state.tenantIds.length === 0) return null

  const draft: AnnouncementDraft = {
    title,
    body,
    severity: SEVERITY_FOR_TYPE[state.type],
    type: state.type,
    audience: state.audience,
    // Sent only where it means something: an ALL audience resolves live, and
    // the API requires the ids for a targeted one.
    ...(state.audience === "SELECTED" ? { tenantIds: state.tenantIds } : {}),
  }

  if (state.delivery === "instant") return { draft, scheduledFor: null }

  if (state.date === "" || state.time === "") return null

  // The instant that WAT wall clock names, never the browser's reading of a
  // zone-less value: 09:00 in the console is 09:00 in Lagos from any desk.
  const scheduledFor = instantWat(state.date, state.time)

  return scheduledFor === null ? null : { draft, scheduledFor }
}

/**
 * Write an announcement and say when it goes.
 *
 * Composing and sending are one step, because the canvas draws one button:
 * either it goes now or it goes on a clock, and the sentence above the button
 * says which, to how many institutions and how many learners. There is no
 * "save as draft" — a draft nobody scheduled is a note to self, not an
 * announcement, and the list draws no row for one.
 */
export function AnnouncementComposer({
  open,
  editing,
  onOpenChange,
}: {
  open: boolean
  /**
   * An unsent announcement being corrected rather than a new one.
   *
   * Only ever a scheduled one — once it has gone out, editing the copy would
   * make the console disagree with what people already received.
   */
  editing?: PlatformAnnouncement
  onOpenChange: (open: boolean) => void
}) {
  const create = useCreateAnnouncement()
  const publish = usePublishAnnouncement()
  const sendNow = useSendAnnouncementNow()
  const schedule = useScheduleAnnouncement()
  const update = useUpdateAnnouncement(editing?.id ?? 0)

  const estate = useEstateOverview()

  // The institutions an edited announcement is already aimed at. The list row
  // carries how many it reaches but not which, so the prefill comes from the
  // announcement's own record.
  const detail = useAnnouncement(
    editing !== undefined && editing.audience !== "ALL" ? editing.id : 0
  )

  const [title, setTitle] = useState(editing?.title ?? "")
  const [body, setBody] = useState(editing?.body ?? "")
  const [type, setType] = useState<AnnouncementType>(editing?.type ?? "GENERAL")
  const [audience, setAudience] = useState<AudienceChoice>(
    editing === undefined || editing.audience === "ALL" ? "ALL" : "SELECTED"
  )
  // Null until the operator touches the picker, so an edit can open on the
  // institutions the announcement already names without an effect to seed it.
  const [picked, setPicked] = useState<number[] | null>(null)
  const [delivery, setDelivery] = useState<Delivery>(
    editing?.scheduledFor === null || editing?.scheduledFor === undefined
      ? "instant"
      : "scheduled"
  )
  const [date, setDate] = useState(
    editing?.scheduledFor === null || editing?.scheduledFor === undefined
      ? ""
      : watDay(editing.scheduledFor)
  )
  const [time, setTime] = useState(
    editing?.scheduledFor === null || editing?.scheduledFor === undefined
      ? DEFAULT_TIME
      : clockWat(editing.scheduledFor)
  )

  const today = todayWat()
  const [month, setMonth] = useState(monthSerial(date === "" ? today : date))

  const busy =
    create.isPending ||
    publish.isPending ||
    sendNow.isPending ||
    schedule.isPending ||
    update.isPending

  const tenantIds = picked ?? (detail.data?.recipients ?? []).map((r) => r.id)

  const allTenants: AudienceTenant[] = estateTenants(
    estate.data?.institutions ?? []
  )

  const fleet: Reach = {
    institutions: estate.data?.totals.institutions ?? null,
    learners: estate.data?.totals.students ?? null,
  }

  const state: ComposerState = {
    title,
    body,
    type,
    audience,
    tenantIds,
    delivery,
    date,
    time,
  }

  const reach = reachOf(audience, tenantIds, allTenants, fleet)
  const payload = composerPayload(state)
  const ready = payload !== null

  /**
   * Back to an empty composer (anClose/anOpenComposer, MI:7358-7362).
   *
   * The console keeps one composer mounted and only hides it, so without this
   * the next "New announcement" opens on the last one's half-written text and
   * its audience — an announcement to everybody, one click from going out.
   */
  const reset = () => {
    setTitle("")
    setBody("")
    setType("GENERAL")
    setAudience("ALL")
    setPicked(null)
    setDelivery("instant")
    setDate("")
    setTime(DEFAULT_TIME)
    setMonth(monthSerial(today))
  }

  const close = () => {
    reset()
    onOpenChange(false)
  }

  const submit = async () => {
    if (payload === null) return

    const id =
      editing === undefined
        ? (await create.mutateAsync(payload.draft)).id
        : (await update.mutateAsync(payload.draft)).id

    if (payload.scheduledFor !== null) {
      await schedule.mutateAsync({ id, scheduledFor: payload.scheduledFor })
    } else if (editing !== undefined && editing.isScheduled) {
      // Sending a scheduled announcement ahead of its own clock is its own
      // verb, and the only one that takes the clock off it — publishing would
      // leave the console showing a send time for something already sent.
      await sendNow.mutateAsync(id)
    } else {
      await publish.mutateAsync({ id, publish: true })
    }

    close()
  }

  if (!open) return null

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
      <div
        onClick={close}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          editing === undefined ? "New announcement" : "Edit announcement"
        }
        style={{
          position: "relative",
          width: 640,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "calc(88vh / var(--zoom))",
          overflow: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 26,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          {editing === undefined ? "New announcement" : "Edit announcement"}
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          Delivered to tenant admin consoles and their email digest.
        </div>

        <Label top={20}>TYPE</Label>
        <Segment
          options={TYPE_SEGMENT}
          value={type}
          disabled={busy}
          onPick={setType}
        />

        <Label>MESSAGE</Label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title — what tenants see first"
          aria-label="Title"
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "var(--card)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "11px 13px",
            fontSize: 13.5,
            color: "var(--txt)",
            // No inline `outline`: the ruled ring — "2px accent outline, 2px
            // offset" (bundle 65 ruling #8, README:1418-1419) — is a stylesheet
            // rule in platform-tokens.css, and an inline outline beats it
            // outright.
            fontFamily: "inherit",
          }}
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="The announcement body. Plain language — tenants forward these to their staff."
          aria-label="Body"
          style={{
            width: "100%",
            boxSizing: "border-box",
            marginTop: 8,
            resize: "vertical",
            background: "var(--card)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "11px 13px",
            fontSize: 13,
            lineHeight: 1.55,
            color: "var(--txt)",
            // No inline `outline`: the ruled ring — "2px accent outline, 2px
            // offset" (bundle 65 ruling #8, README:1418-1419) — is a stylesheet
            // rule in platform-tokens.css, and an inline outline beats it
            // outright.
            fontFamily: "inherit",
          }}
        />

        <Label>AUDIENCE</Label>
        <AudiencePicker
          audience={audience}
          tenantIds={tenantIds}
          tenants={largestTenants(allTenants)}
          reach={reach}
          disabled={busy}
          onChange={(next) => {
            setAudience(next.audience)
            setPicked(next.tenantIds)
          }}
        />

        <Label>DELIVERY</Label>
        <Segment
          options={DELIVERY_SEGMENT}
          value={delivery}
          disabled={busy}
          onPick={setDelivery}
        />

        {delivery === "scheduled" && (
          <div
            style={{
              display: "flex",
              gap: 24,
              marginTop: 14,
              alignItems: "flex-start",
            }}
          >
            <div style={{ width: 250, flex: "0 0 250px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "28px 1fr 28px",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <Chevron
                  direction="prev"
                  onClick={() => setMonth((m) => m - 1)}
                />
                <div
                  style={{
                    textAlign: "center",
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  {monthLabel(month)}
                </div>
                <Chevron
                  direction="next"
                  onClick={() => setMonth((m) => m + 1)}
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, 1fr)",
                  marginBottom: 4,
                }}
              >
                {DOWS.map((dow) => (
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
                {monthCells(month, today, date).map((cell) => (
                  <button
                    key={cell.day}
                    type="button"
                    disabled={cell.past || busy}
                    aria-label={fmtDayYear(cell.day)}
                    aria-pressed={cell.selected}
                    onClick={() => setDate(cell.day)}
                    style={{
                      height: 32,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      cursor: cell.past ? "default" : "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12.5,
                        background: cell.selected
                          ? "var(--accent)"
                          : "transparent",
                        color: cell.selected
                          ? "#fff"
                          : cell.past
                            ? "var(--line-strong)"
                            : cell.inMonth
                              ? "var(--txt)"
                              : "var(--txt4)",
                        fontWeight: cell.selected ? 600 : 400,
                      }}
                    >
                      {cell.n}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 11,
                  letterSpacing: ".07em",
                  color: "var(--txt4)",
                  marginBottom: 8,
                }}
              >
                TIME (WAT)
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {SEND_TIMES.map((option) => {
                  const on = time === option

                  return (
                    <button
                      key={option}
                      type="button"
                      className="qhub-mono"
                      disabled={busy}
                      aria-pressed={on}
                      onClick={() => setTime(option)}
                      style={{
                        fontSize: 11.5,
                        padding: "7px 11px",
                        borderRadius: 9,
                        color: on ? "#fff" : "var(--txt2)",
                        background: on ? "var(--accent)" : "var(--panel)",
                        border: "none",
                        cursor: busy ? "default" : "pointer",
                      }}
                    >
                      {option}
                    </button>
                  )
                })}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 12,
                  lineHeight: 1.5,
                }}
              >
                Scheduled sends can be edited or cancelled from the list until
                they go out.
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          <div style={{ fontSize: 12, color: "var(--txt3)" }}>
            {previewSentence(state, reach)}
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={close}
              disabled={busy}
              style={{
                border: "1px solid var(--line-strong)",
                color: "var(--txt2)",
                background: "transparent",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 10,
                cursor: busy ? "default" : "pointer",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!ready || busy}
              onClick={() => void submit()}
              style={{
                background:
                  ready && !busy ? "var(--accent)" : "var(--line-strong)",
                color: ready && !busy ? "#fff" : "var(--txt4)",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready && !busy ? "pointer" : "default",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {submitLabel(delivery)}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** The drawn segmented control, shared by TYPE and DELIVERY (seg, MI:5152). */
function Segment<T extends string>({
  options,
  value,
  disabled,
  onPick,
}: {
  options: Array<{ value: T; label: string }>
  value: T
  disabled?: boolean
  onPick: (next: T) => void
}) {
  return (
    <div
      style={{
        display: "flex",
        background: "var(--panel)",
        borderRadius: 11,
        padding: 3,
        width: "fit-content",
      }}
    >
      {options.map((option) => {
        const on = value === option.value

        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => onPick(option.value)}
            style={{
              fontSize: 12.5,
              fontWeight: on ? 600 : 400,
              color: on ? "var(--txt)" : "var(--txt3)",
              background: on ? "var(--card)" : "transparent",
              boxShadow: on ? "var(--shadow-sm)" : "none",
              padding: "7px 14px",
              borderRadius: 9,
              border: "none",
              cursor: disabled === true ? "default" : "pointer",
              fontFamily: "inherit",
            }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/** The month arrows (MI:3958-3965). */
function Chevron({
  direction,
  onClick,
}: {
  direction: "prev" | "next"
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === "prev" ? "Previous month" : "Next month"}
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        color: "var(--txt3)",
        background: "transparent",
        border: "none",
        padding: 0,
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
      >
        <path
          d={direction === "prev" ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"}
        />
      </svg>
    </button>
  )
}

function Label({
  children,
  top = 18,
}: {
  children: React.ReactNode
  top?: number
}) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: ".07em",
        color: "var(--txt4)",
        marginTop: top,
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  )
}
