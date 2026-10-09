import {
  DASH,
  accDateTime,
  chip,
  repairBadge,
  type Badge,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type { HallWithBeds, MaintenanceRow } from "@/services/accommodationApi"

/**
 * Accommodation → Maintenance (`acTMt`).
 *
 * Canvas authority: the `<!-- maintenance -->` block and js:426-440, plus the
 * `assign` and `resolve` dialogs (js:536-552).
 *
 * THE ORDER IS THE SERVER'S. The canvas sorts URGENT first and then by due
 * date; `MaintenanceController::index` already does exactly that
 * (`FIELD(urgency,'URGENT') DESC`, then `due_at`) before paging. Re-sorting
 * here would reorder one page against the whole set, so nothing below sorts.
 */

export const MAINTENANCE_SUB =
  "Reported by residents in the student app · urgent within 24 hours, normal within 3 days · the resident confirms the fix or reopens it"

export const MAINTENANCE_EMPTY = "Nothing here."

export const MAINTENANCE_COLUMNS = "86px minmax(0,2fr) minmax(0,1fr) 190px auto"

export type MaintenanceGroup = "open" | "resolved" | "closed" | "all"

/**
 * The four drawn chips — WITHOUT COUNTS, for the reason the residents chips
 * are. `GET /maintenance` is paged and answers one `meta.total` for the group
 * it was asked with; the other three have no read. Reported.
 */
export function maintenanceChips(
  active: MaintenanceGroup
): Chip<MaintenanceGroup>[] {
  return (
    [
      ["open", "Open"],
      ["resolved", "Awaiting resident"],
      ["closed", "Closed"],
      ["all", "All"],
    ] as const
  ).map(([key, label]) => chip<MaintenanceGroup>(key, label, key === active))
}

export type RepairNextAction = {
  label: string
  /** "assign" opens the assign dialog, "resolve" the resolve dialog. */
  act: "assign" | "start" | "resolve"
}

/** The next action by status (js:430-433). RESOLVED and CLOSED have none. */
export function repairNextAction(status: string): RepairNextAction | null {
  if (status === "REPORTED") return { label: "Assign", act: "assign" }
  // REOPENED assigns through the same route, with the previous tradesperson
  // pre-selected (js:431).
  if (status === "REOPENED") return { label: "Assign", act: "assign" }
  if (status === "ASSIGNED") return { label: "Start work", act: "start" }
  if (status === "IN_PROGRESS")
    return { label: "Mark resolved", act: "resolve" }

  return null
}

export type MaintenanceTableRow = {
  id: number
  ref: string
  urgency: string
  urgencyTone: string
  urgencyBg: string
  desc: string
  meta: string
  staff: string
  due: string
  dueColor: string
  status: Badge
  statusKey: string
  next: RepairNextAction | null
  assignee: string
  category: string
}

/**
 * The five drawn cells (acMtRows, js:434-438).
 *
 * `overdue` IS THE SERVER'S and is read rather than recomputed: it is false
 * for a RESOLVED row past its date, which a client comparing `dueAt` to the
 * clock would get wrong.
 *
 * THE ROOM NUMBER IS NOT SERVED. The drawn meta line names the room; the
 * repair row carries `roomId` and no room number, and no read turns one into
 * the other without a hall-and-floor round trip per row. The drawn sentence
 * keeps its shape with the canvas's dash in that one slot. Reported.
 */
export function maintenanceRows(
  rows: readonly MaintenanceRow[],
  halls: readonly HallWithBeds[]
): MaintenanceTableRow[] {
  return rows.map((row) => {
    const urgent = row.urgency === "URGENT"
    const hall =
      row.hallId === null
        ? null
        : (halls.find((h) => h.id === row.hallId) ?? null)

    const entry = row.mayEnter
      ? "May enter when out"
      : "Only when the resident is in"

    const due = row.open
      ? row.overdue
        ? `Overdue · was due ${accDateTime(row.dueAt)}`
        : `Due ${accDateTime(row.dueAt)}`
      : `Reported ${accDateTime(row.reportedAt)}`

    return {
      id: row.id,
      ref: row.reference,
      urgency: urgent ? "URGENT" : "NORMAL",
      urgencyTone: urgent ? "var(--neg)" : "var(--txt3)",
      urgencyBg: urgent ? "var(--neg-bg)" : "var(--panel)",
      desc: row.description,
      meta: [
        row.category,
        hall?.name ?? DASH,
        DASH,
        row.residentName ?? DASH,
        entry,
      ].join(" · "),
      staff:
        row.assignee === null || row.assignee === ""
          ? "Unassigned"
          : row.assignee,
      due,
      dueColor: row.open && row.overdue ? "var(--neg)" : "var(--txt4)",
      status: repairBadge(row.status),
      statusKey: row.status,
      next: repairNextAction(row.status),
      assignee: row.assignee ?? "",
      category: row.category,
    }
  })
}

export function startedNotice(reference: string): string {
  return `${reference} — work started`
}

// ---- the `assign` dialog ---------------------------------------------------

/**
 * The six named tradespeople the dialog chips (STAFF, js:48).
 *
 * A CANVAS FIXTURE WITH NO ENDPOINT. `AssignRepairRequest` takes a free-text
 * `assignee` (min 2, max 120) and there is no staff directory anywhere in the
 * module, so these are the drawn names and nothing more. They are lifted
 * because they are drawn; reported, because a tenant's own tradespeople are
 * not these six and no read serves them.
 */
export const REPAIR_STAFF: readonly { name: string; trade: string }[] = [
  { name: "I. Musa", trade: "Plumbing" },
  { name: "C. Obi", trade: "Electrical" },
  { name: "T. Lawal", trade: "Furniture" },
  { name: "F. Salami", trade: "Doors & locks" },
  { name: "B. Umeh", trade: "Cleaning" },
  { name: "PestAway Ltd", trade: "Pest control" },
]

export function repairStaffChips(selected: string): Chip<string>[] {
  return REPAIR_STAFF.map((staff) =>
    chip(staff.name, `${staff.name} · ${staff.trade}`, staff.name === selected)
  )
}

/**
 * Who the assign dialog opens with pre-selected (js:430-431): the
 * tradesperson whose trade matches the repair's category, and on a REOPENED
 * repair the one who had it before.
 */
export function defaultAssignee(row: MaintenanceTableRow): string {
  if (row.statusKey === "REOPENED" && row.assignee !== "") return row.assignee

  const matched = REPAIR_STAFF.find((staff) => staff.trade === row.category)

  return (matched ?? REPAIR_STAFF[0]).name
}

export function assignDialog(row: MaintenanceTableRow): {
  title: string
  sub: string
  label: string
} {
  return {
    title: `Assign ${row.ref}`,
    sub: `${row.category} · ${row.desc}`,
    label: "Assign",
  }
}

export function assignedNotice(reference: string, staff: string): string {
  return `${reference} assigned to ${staff}`
}

// ---- the `resolve` dialog --------------------------------------------------

export const RESOLVE_PLACEHOLDER = "What was done — the resident reads this"

export const RESOLVE_SUB =
  "The resident confirms the fix or reopens it from the app."

export function resolveDialog(row: MaintenanceTableRow): {
  title: string
  sub: string
  label: string
  notice: string
} {
  return {
    title: `Resolve ${row.ref}`,
    sub: RESOLVE_SUB,
    label: "Mark resolved",
    notice: `${row.ref} resolved — waiting on the resident`,
  }
}

/** `MaintenanceRequest::MINIMUM_FIX_NOTE`, which is the drawn floor. */
export const MINIMUM_FIX_NOTE = 5
