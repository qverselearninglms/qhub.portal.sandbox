"use client"

import { useState } from "react"

import {
  MONTHS_SHORT,
  fmtDay,
  instantWat,
  isoDay,
  todayWat,
  weekdayOf,
} from "@/lib/datetime"
import { useSessionDraft } from "@/lib/session/drafts"
import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import type { Institution } from "@/modules/institutions/types"
import { useEscape } from "@/modules/learn/useEscape"
import {
  useAssignableAdmins,
  useCreateTask,
} from "@/modules/platform-tasks/hooks/use-platform-tasks"
import {
  TASK_PRIORITIES,
  type AssignableAdmin,
  type CreateTaskPayload,
  type PlatformTask,
  type TaskPriority,
} from "@/modules/platform-tasks/types"

/**
 * The New task composer — bundle 70, README:1599-1631; drawn at MI:927-1032
 * (markup) and MI:6084-6175 (state). Wholly new in bundle 45.
 *
 * The field order IS the decision: title → description → assignee → priority
 * → institution → resolve-by (answer 2). It walks the raiser from what the
 * work is, through who it belongs to, to when it is owed — and the resolve-by
 * comes last because the sentence beneath it can only be written once the
 * assignee is known.
 *
 * Two things the ruling settles that are easy to get wrong the other way:
 *
 *   STEPS ARE NOT HERE (answer 4). POST /platform/tasks validates a steps[],
 *   and the composer does not send one. Steps are the assignee's account of
 *   how they are doing the work, and handing somebody a pre-written checklist
 *   is a different thing from handing them a task. The API's array is for
 *   programmatic creation.
 *
 *   CANCEL DISCARDS, NO CONFIRM (answer 7). Every other composer in this
 *   console does, and a confirm on an unsaved draft trains people to dismiss
 *   confirms. Escape is the same act, through the shared hook.
 */

/* ------------------------------------------------------------------ copy */

/**
 * The priority chips, drawn with their meaning rather than their name alone
 * (README:1630) — the chip has to say what picking it asks of the assignee.
 */
export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  URGENT: "URGENT — drop other work",
  HIGH: "HIGH — this week",
  NORMAL: "NORMAL",
}

/** The meta under a hit in the assignee dropdown (MI:6116). */
export function adminMeta(admin: AssignableAdmin): string {
  return admin.role + " · holds tasks.read"
}

/**
 * The sentence under the resolve-by chips, which states the choice both ways
 * (README:1609-1613, MI:6161-6163).
 *
 * It names the assignee where one is chosen, and falls back to "the assignee"
 * where none is — the line is about what the resolve-by does to whoever ends
 * up holding the task, and that is true before anybody is picked.
 */
export function dueNote(hasDue: boolean, assignee: string | null): string {
  const who = assignee === null || assignee === "" ? "the assignee" : assignee

  return hasDue
    ? `With a resolve-by, ${who} accepts in one click — the deadline is yours, and their response clock runs against it.`
    : `Without one, ${who} picks their own timeline when they accept — that choice is what starts their clock.`
}

/**
 * The raiser's receipt (README:1615-1620, MI:6166-6174).
 *
 * The title is wrapped in curly quotation marks and carries " for
 * {institution}" where one was pinned. `assignee` is the display name the
 * composer offered, not the username the created row will show: the receipt
 * is the raiser being told what they just did, in the words they just read.
 * `due` is the whole drawn due — "21 Sep · 12:00 WAT" — or null, which swaps
 * the resolve-by clause for the one about the assignee picking a timeline.
 */
export function taskReceipt(receipt: {
  reference: string
  title: string
  institution: string | null
  assignee: string | null
  due: string | null
}): string {
  const titled =
    "“" +
    receipt.title +
    "”" +
    (receipt.institution === null ? "" : " for " + receipt.institution)

  if (receipt.assignee === null) {
    return `${receipt.reference} — ${titled} created unassigned · it sits in the fleet queue until someone takes it`
  }

  const timing =
    receipt.due === null
      ? " · they pick a timeline on accepting"
      : ` · resolve by ${receipt.due} · one-click accept`

  return `${receipt.reference} — ${titled} assigned to ${receipt.assignee}${timing} · they've been notified`
}

/* --------------------------------------------------------------- the list */

/**
 * The assignee dropdown's hits.
 *
 * The whole directory, filtered here: GET /platform/tasks/assignable returns
 * every admin holding tasks.read, sorted by username, and takes no query
 * parameter. The match is on the name AND the role, case-insensitively, as
 * drawn (MI:6114-6117) — an operator who knows somebody is in billing can
 * type that instead of a name. Uncapped: the six-hit cap belongs to the
 * institution picker below, which searches hundreds of tenants.
 */
export function assignableHits(
  admins: AssignableAdmin[],
  query: string
): AssignableAdmin[] {
  const q = query.trim().toLowerCase()

  if (q === "") return admins

  return admins.filter(
    (admin) =>
      admin.name.toLowerCase().includes(q) ||
      admin.role.toLowerCase().includes(q)
  )
}

/** The initials in the circle: first letters of the name, at most two. */
export function initials(name: string): string {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

/**
 * The institution picker's cap (README:1604-1606).
 *
 * Six hits and a count of what is left, because the estate scales to hundreds
 * of tenants and a chip wall of them is not a control. The remainder is taken
 * from the endpoint's own total where there is one, so the line counts every
 * match rather than the tail of one page.
 */
export const INSTITUTION_HIT_CAP = 6

export function institutionHits(
  matches: Institution[],
  total?: number
): { hits: Institution[]; more: number } {
  const hits = matches.slice(0, INSTITUTION_HIT_CAP)
  const counted = Math.max(total ?? matches.length, matches.length)

  return { hits, more: counted - hits.length }
}

/** The line under the six (MI:6134). */
export function moreLine(more: number): string {
  return `and ${more} more — keep typing to narrow`
}

/* ------------------------------------------------------------ the calendar */

/** Monday-first, as drawn (MI:6152). */
export const DOW_LABELS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const

/** The WAT time chips (README:1608, MI:6157). */
export const TIME_CHIPS = ["09:00", "12:00", "15:00", "18:00"] as const

/** What a picked day means before a time is picked (MI:6156). */
export const DEFAULT_TIME = "12:00"

export type MonthAt = { year: number; month: number }

export type DayCell = {
  key: string
  label: string
  /** The ISO day, or null for a leading blank before the 1st. */
  day: string | null
  past: boolean
}

/**
 * The days of one month, blanks first so the 1st lands under its weekday.
 *
 * Built out of ISO day strings rather than a local Date, because the console
 * is pinned to the Lagos clock: a browser in Los Angeles reading `getDate()`
 * off a Date would grey out a day that has not passed in Lagos yet. "Past" is
 * a string comparison against the WAT today for the same reason.
 */
export function monthCells(
  year: number,
  month: number,
  today: string
): DayCell[] {
  const cells: DayCell[] = []
  // Date counts Sunday as 0; the grid starts on Monday.
  const offset = (weekdayOf(isoDay(year, month, 1)) + 6) % 7

  for (let blank = 0; blank < offset; blank++) {
    cells.push({ key: `blank-${blank}`, label: "", day: null, past: false })
  }

  // Day 0 of the next month is the last day of this one, read back on UTC so
  // no zone can move it.
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

  for (let date = 1; date <= days; date++) {
    const day = isoDay(year, month, date)

    cells.push({ key: day, label: String(date), day, past: day < today })
  }

  return cells
}

/** "SEP 2026" — the month header (MI:6147). */
export function monthLabel(at: MonthAt): string {
  return `${MONTHS_SHORT[at.month]?.toUpperCase() ?? ""} ${at.year}`
}

/** The ‹ and › steps, carrying the year over at the ends. */
export function shiftMonth(at: MonthAt, by: number): MonthAt {
  const months = at.year * 12 + at.month + by

  return { year: Math.floor(months / 12), month: ((months % 12) + 12) % 12 }
}

/**
 * The second resolve-by chip's label: the prompt, or the picked moment
 * (README:1609).
 */
export function dueChipLabel(day: string | null, time: string): string {
  return day === null ? "Pick date & time…" : `${fmtDay(day)} · ${time} WAT`
}

/** The receipt's due, which is the chip's label without the prompt case. */
export function dueReceipt(day: string | null, time: string): string | null {
  return day === null ? null : `${fmtDay(day)} · ${time} WAT`
}

/* ------------------------------------------------------------- the payload */

/** Three characters of title arms the CTA; two leaves it inert (README:1631). */
export function canCreate(title: string): boolean {
  return title.trim().length > 2
}

/** "Create & assign" with somebody to assign to, "Create task" without. */
export function ctaLabel(assignee: AssignableAdmin | null): string {
  return assignee === null ? "Create task" : "Create & assign"
}

/**
 * What goes on the wire.
 *
 * Optional fields are left off rather than sent empty — a stored blank body
 * reads later as a description somebody wrote and said nothing — and there is
 * no `steps` key at all (answer 4).
 */
export function newTaskPayload(draft: {
  title: string
  body: string
  priority: TaskPriority
  assignee: AssignableAdmin | null
  institution: Institution | null
  resolveBy: string | null
}): CreateTaskPayload {
  const payload: CreateTaskPayload = {
    title: draft.title.trim(),
    priority: draft.priority,
  }

  if (draft.body.trim() !== "") payload.body = draft.body.trim()
  if (draft.assignee !== null) payload.assignedTo = draft.assignee.id
  if (draft.institution !== null) payload.tenantId = draft.institution.id
  if (draft.resolveBy !== null) payload.resolveBy = draft.resolveBy

  return payload
}

/* ---------------------------------------------------------------- the draw */

const FIELD_LABEL = {
  fontSize: 12,
  fontWeight: 600,
  margin: "14px 0 6px",
} as const

const INPUT = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // platform-tokens.css, and an inline outline beats it outright. One object, 4
  // fields, one deletion.
  fontFamily: "inherit",
} as const

const DROPDOWN = {
  position: "absolute",
  top: "calc(100% + 4px)",
  left: 0,
  right: 0,
  zIndex: 5,
  background: "var(--surface-solid)",
  border: "1px solid var(--line-strong)",
  borderRadius: 12,
  boxShadow: "var(--shadow-pop)",
  overflow: "auto",
  padding: 4,
} as const

const HIT = {
  display: "flex",
  alignItems: "center",
  gap: 9,
  padding: "8px 10px",
  borderRadius: 8,
  cursor: "pointer",
  width: "100%",
  background: "transparent",
  border: "none",
  textAlign: "left",
  color: "var(--txt)",
  fontFamily: "inherit",
} as const

const PICKED = {
  display: "flex",
  alignItems: "center",
  gap: 9,
  background: "var(--accent-soft)",
  border: "1px solid var(--accent-brd)",
  borderRadius: 10,
  padding: "8px 12px",
} as const

const EMPTY_LINE = {
  padding: "10px 12px",
  fontSize: 12,
  color: "var(--txt4)",
} as const

/** The chip states the canvas builds from one helper (MI:6086). */
function chip(on: boolean) {
  return {
    fontSize: 12,
    fontWeight: on ? 600 : 400,
    color: on ? "var(--accent)" : "var(--txt3)",
    background: on ? "var(--accent-soft)" : "transparent",
    border: on ? "1px solid var(--accent-brd)" : "1px solid var(--line-strong)",
    borderRadius: 999,
    padding: "6px 13px",
    cursor: "pointer",
    fontFamily: "inherit",
  } as const
}

/** The ✕ that clears a picked assignee or institution (MI:6115, MI:6130). */
function ClearButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      style={{
        marginLeft: "auto",
        fontSize: 12,
        color: "var(--txt4)",
        cursor: "pointer",
        padding: "2px 6px",
        background: "transparent",
        border: "none",
        fontFamily: "inherit",
      }}
    >
      ✕
    </button>
  )
}

export function NewTaskDialog({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")

  /*
   * What the session warning promises about this composer: "Anything you'd
   * saved stays saved; open drafts are kept on this device." The console's
   * session engine cannot see inside this dialog, so the two fields name
   * themselves to it while they are open — under the canvas's own keys
   * (MI:6174-6175), so a kept record reads the same as the drawing's.
   */
  useSessionDraft("console", "nkTitle", title)
  useSessionDraft("console", "nkBody", body)

  const [assignee, setAssignee] = useState<AssignableAdmin | null>(null)
  const [assigneeQuery, setAssigneeQuery] = useState("")
  const [assigneeOpen, setAssigneeOpen] = useState(false)

  const [priority, setPriority] = useState<TaskPriority>("NORMAL")

  const [institution, setInstitution] = useState<Institution | null>(null)
  const [institutionQuery, setInstitutionQuery] = useState("")
  const [institutionOpen, setInstitutionOpen] = useState(false)

  const [calendarOpen, setCalendarOpen] = useState(false)
  const [dueDay, setDueDay] = useState<string | null>(null)
  const [dueTime, setDueTime] = useState<string>(DEFAULT_TIME)

  const today = todayWat()
  const [month, setMonth] = useState<MonthAt>(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)) - 1,
  }))

  // Cancel and Escape are the same act, and the ruling says it takes no
  // confirm either way.
  useEscape(onClose)

  const directory = useAssignableAdmins()
  const admins = assignableHits(directory.data ?? [], assigneeQuery)

  // The tenants endpoint's own search, so the count below is of every match
  // in the estate and not of one page of it.
  const tenants = useInstitutions({
    ...(institutionQuery.trim() === ""
      ? {}
      : { search: institutionQuery.trim() }),
    perPage: INSTITUTION_HIT_CAP,
  })
  const { hits, more } = institutionHits(
    tenants.data?.data ?? [],
    tenants.data?.meta.total
  )

  const create = useCreateTask()

  const armed = canCreate(title)
  const resolveBy = dueDay === null ? null : instantWat(dueDay, dueTime)

  function submit() {
    if (!armed || create.isPending) return

    const due = dueReceipt(dueDay, dueTime)
    const named = assignee === null ? null : assignee.name
    const pinned = institution === null ? null : institution.name

    create.mutate(
      {
        payload: newTaskPayload({
          title,
          body,
          priority,
          assignee,
          institution,
          resolveBy,
        }),
        receipt: (task: PlatformTask) =>
          taskReceipt({
            reference: task.reference,
            title: title.trim(),
            institution: pinned,
            assignee: named,
            due,
          }),
      },
      { onSuccess: onClose }
    )
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* The backdrop stays the div it is drawn as: its keyboard answer is
          Escape, above, not a tab stop on an invisible layer. */}
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(10,14,20,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="New task"
        style={{
          position: "relative",
          width: 600,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "88vh",
          overflow: "auto",
          background: "var(--surface-solid)",
          borderRadius: 20,
          boxShadow: "var(--shadow-pop)",
          padding: "26px 28px",
          color: "var(--txt)",
        }}
      >
        <div style={{ fontSize: 17, fontWeight: 600 }}>New task</div>
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "4px 0 16px",
          }}
        >
          Internal work for the team — the assignee accepts it with a timeline
          unless you set a resolve-by here.
        </div>

        {/* ---------------------------------------------------------- title */}
        <div style={{ ...FIELD_LABEL, margin: "0 0 6px" }}>Title</div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, 200))}
          placeholder="e.g. Reconcile UNILAG's September invoices"
          style={INPUT}
        />

        {/* ---------------------------------------------------- description */}
        <div style={FIELD_LABEL}>
          Description{" "}
          <span style={{ fontWeight: 400, color: "var(--txt4)" }}>
            · optional
          </span>
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, 5000))}
          rows={3}
          placeholder="What done looks like, links, context"
          style={{ ...INPUT, resize: "vertical" }}
        />

        {/* ------------------------------------------------------- assignee */}
        <div style={FIELD_LABEL}>
          Assign to{" "}
          <span style={{ fontWeight: 400, color: "var(--txt4)" }}>
            · tasks are internal — leave unassigned and it sits in the fleet
            queue until someone takes it
          </span>
        </div>
        <div style={{ position: "relative" }}>
          {assignee === null ? (
            <input
              value={assigneeQuery}
              onChange={(e) => {
                setAssigneeQuery(e.target.value)
                setAssigneeOpen(true)
              }}
              onFocus={() => setAssigneeOpen(true)}
              placeholder="Search platform admins…"
              style={INPUT}
            />
          ) : (
            <div style={PICKED}>
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  background: "var(--accent)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontWeight: 600,
                }}
              >
                {initials(assignee.name)}
              </div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                {assignee.name}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                {assignee.role}
              </div>
              <ClearButton
                label="Clear assignee"
                onClick={() => {
                  setAssignee(null)
                  setAssigneeQuery("")
                }}
              />
            </div>
          )}

          {assigneeOpen && assignee === null && (
            <div style={{ ...DROPDOWN, maxHeight: 220 }}>
              {admins.map((admin) => (
                <button
                  type="button"
                  key={admin.id}
                  onClick={() => {
                    setAssignee(admin)
                    setAssigneeOpen(false)
                    setAssigneeQuery("")
                  }}
                  style={HIT}
                >
                  <div
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      background: "var(--panel)",
                      color: "var(--txt2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 10,
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {initials(admin.name)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                      {admin.name}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                      {adminMeta(admin)}
                    </div>
                  </div>
                </button>
              ))}

              {/* Only once the directory has answered, and only if it did.
                  An empty array is a real answer and this line is the drawn
                  one for it; the same line over a request still in flight — or
                  one that failed — would be a claim about a list nobody has
                  seen. Nothing is drawn for a failed fetch, so nothing is
                  said. */}
              {admins.length === 0 &&
                !directory.isPending &&
                !directory.isError && (
                  <div style={EMPTY_LINE}>
                    Nobody matches — only admins holding tasks.read can be
                    assigned.
                  </div>
                )}
            </div>
          )}
        </div>

        {/* ------------------------------------------------------- priority */}
        <div style={FIELD_LABEL}>Priority</div>
        <div style={{ display: "flex", gap: 6 }}>
          {TASK_PRIORITIES.map((value) => (
            <button
              type="button"
              key={value}
              onClick={() => setPriority(value)}
              style={chip(priority === value)}
            >
              {PRIORITY_LABELS[value]}
            </button>
          ))}
        </div>

        {/* ---------------------------------------------------- institution */}
        <div style={FIELD_LABEL}>
          Institution it concerns{" "}
          <span style={{ fontWeight: 400, color: "var(--txt4)" }}>
            · optional — leave empty and the task is estate-wide
          </span>
        </div>
        <div style={{ position: "relative" }}>
          {institution === null ? (
            <input
              value={institutionQuery}
              onChange={(e) => {
                setInstitutionQuery(e.target.value)
                setInstitutionOpen(true)
              }}
              onFocus={() => setInstitutionOpen(true)}
              placeholder="Search all institutions…"
              style={INPUT}
            />
          ) : (
            <div style={PICKED}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>
                {institution.name}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                this task is pinned to the tenant
              </div>
              <ClearButton
                label="Clear institution"
                onClick={() => {
                  setInstitution(null)
                  setInstitutionQuery("")
                }}
              />
            </div>
          )}

          {institutionOpen && institution === null && (
            <div style={{ ...DROPDOWN, maxHeight: 200 }}>
              {hits.map((tenant) => (
                <button
                  type="button"
                  key={tenant.id}
                  onClick={() => {
                    setInstitution(tenant)
                    setInstitutionOpen(false)
                    setInstitutionQuery("")
                  }}
                  style={HIT}
                >
                  <div
                    style={{
                      minWidth: 0,
                      fontSize: 12.5,
                      fontWeight: 500,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {tenant.name}
                  </div>
                  {/* The lifecycle the console names it by everywhere else —
                      the drawer draws the same word on its own pill. */}
                  <div
                    style={{
                      marginLeft: "auto",
                      fontSize: 11,
                      color: "var(--txt4)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tenant.status}
                  </div>
                </button>
              ))}

              {more > 0 && (
                <div
                  style={{
                    padding: "8px 10px",
                    fontSize: 11,
                    color: "var(--txt4)",
                  }}
                >
                  {moreLine(more)}
                </div>
              )}

              {/* Same reading as the assignee list above: only once the
                  estate has answered, and only if it did. */}
              {hits.length === 0 && !tenants.isPending && !tenants.isError && (
                <div style={EMPTY_LINE}>
                  No institution matches — the task can stay estate-wide.
                </div>
              )}
            </div>
          )}
        </div>

        {/* ------------------------------------------------------ resolve-by */}
        <div style={FIELD_LABEL}>
          Resolve-by{" "}
          <span style={{ fontWeight: 400, color: "var(--txt4)" }}>
            · optional · WAT
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button
            type="button"
            onClick={() => {
              setDueDay(null)
              setCalendarOpen(false)
            }}
            style={chip(dueDay === null)}
          >
            No deadline
          </button>
          <button
            type="button"
            onClick={() => setCalendarOpen((open) => !open)}
            style={chip(dueDay !== null)}
          >
            {dueChipLabel(dueDay, dueTime)}
          </button>
        </div>

        {calendarOpen && (
          <div
            style={{
              background: "var(--panel)",
              borderRadius: 12,
              padding: "12px 14px",
              marginTop: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
              }}
            >
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setMonth((at) => shiftMonth(at, -1))}
                style={{
                  cursor: "pointer",
                  color: "var(--txt3)",
                  fontSize: 13,
                  padding: "2px 8px",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                ‹
              </button>
              <div
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 11,
                  letterSpacing: ".08em",
                  fontWeight: 600,
                }}
              >
                {monthLabel(month)}
              </div>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setMonth((at) => shiftMonth(at, 1))}
                style={{
                  cursor: "pointer",
                  color: "var(--txt3)",
                  fontSize: 13,
                  padding: "2px 8px",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                ›
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 2,
              }}
            >
              {DOW_LABELS.map((dow) => (
                <div
                  key={dow}
                  style={{
                    textAlign: "center",
                    fontSize: 9,
                    color: "var(--txt4)",
                    fontWeight: 600,
                    padding: "3px 0",
                  }}
                >
                  {dow}
                </div>
              ))}

              {monthCells(month.year, month.month, today).map((cell) =>
                cell.day === null ? (
                  <div key={cell.key} />
                ) : (
                  <button
                    type="button"
                    key={cell.key}
                    disabled={cell.past}
                    onClick={() => setDueDay(cell.day)}
                    style={{
                      textAlign: "center",
                      fontSize: 11.5,
                      padding: "6px 0",
                      borderRadius: 7,
                      border: "none",
                      fontFamily: "inherit",
                      cursor: cell.past ? "default" : "pointer",
                      color: cell.past
                        ? "var(--txt4)"
                        : dueDay === cell.day
                          ? "#fff"
                          : "var(--txt2)",
                      background:
                        dueDay === cell.day ? "var(--accent)" : "transparent",
                      fontWeight: dueDay === cell.day ? 600 : 400,
                    }}
                  >
                    {cell.label}
                  </button>
                )
              )}
            </div>

            <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
              {TIME_CHIPS.map((time) => (
                <button
                  type="button"
                  key={time}
                  onClick={() => setDueTime(time)}
                  style={{
                    ...chip(dueTime === time),
                    fontFamily: "'Geist Mono', monospace",
                    fontSize: 11,
                    borderRadius: 8,
                    padding: "6px 11px",
                  }}
                >
                  {time}
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          style={{
            fontSize: 11.5,
            color: dueDay === null ? "var(--txt4)" : "var(--txt3)",
            marginTop: 7,
            lineHeight: 1.55,
          }}
        >
          {dueNote(dueDay !== null, assignee === null ? null : assignee.name)}
        </div>

        {/* ------------------------------------------------------- the foot */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 20,
          }}
        >
          {/* Discards, with no confirm — README:1621. */}
          <button
            type="button"
            onClick={onClose}
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              padding: "10px 6px",
              cursor: "pointer",
              background: "transparent",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!armed || create.isPending}
            style={{
              marginLeft: "auto",
              background: armed ? "var(--accent)" : "var(--line-strong)",
              color: armed ? "#fff" : "var(--txt4)",
              fontSize: 13,
              fontWeight: 500,
              padding: "11px 20px",
              borderRadius: 11,
              border: "none",
              cursor: armed ? "pointer" : "default",
              fontFamily: "inherit",
            }}
          >
            {ctaLabel(assignee)}
          </button>
        </div>
      </div>
    </div>
  )
}
