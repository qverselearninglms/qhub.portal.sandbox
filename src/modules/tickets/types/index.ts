export type TicketStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED"
export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT"

/**
 * Priority as the console draws it: P1–P3, on every ticket surface.
 *
 * The API stores the enum above and refuses anything else (Ticket::PRIORITIES),
 * so a P-label posted as-is is a 422 — which is how Log ticket failed on every
 * submit. The labels are display only: every write goes through
 * PRIORITY_TO_ENUM and every read through priorityLevel, one map both ways, so
 * what the console sends and what it shows cannot drift apart.
 */
export const PRIORITY_LEVELS = ["P1", "P2", "P3"] as const
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number]

/**
 * Deliberately has no path to LOW: the console never writes it. A ticket only
 * carries LOW if something else set it — seed data, or an older client going
 * straight to the update endpoint. Such a ticket is drawn as P3, with the
 * fold said out loud in the drawer meta (bundle 67 ruling 13, README:1487,
 * which corrects the byte-identical half of D-01).
 */
export const PRIORITY_TO_ENUM = {
  P1: "URGENT",
  P2: "HIGH",
  P3: "NORMAL",
} as const satisfies Record<PriorityLevel, TicketPriority>

/**
 * Every stored priority has a drawn label. Bundle 67 ruling 13 (README:1487):
 * LOW folds into P3 on display ("P3 · low" in the meta); never created.
 *
 * The fold is one-way — reading LOW shows P3, and the console still has no
 * way to write it. The chip carries the level alone; the "· low" the ruling
 * names is the meta line's, and priorityMeta is what puts it there.
 */
const ENUM_TO_PRIORITY: Record<TicketPriority, PriorityLevel> = {
  URGENT: "P1",
  HIGH: "P2",
  NORMAL: "P3",
  LOW: "P3",
}

/** The P-label a stored priority is drawn with. */
export function priorityLevel(priority: TicketPriority): PriorityLevel {
  return ENUM_TO_PRIORITY[priority]
}

/**
 * The priority as the drawer meta says it. P1–P3 as drawn, except that a
 * stored LOW says its fold out loud — "P3 · low" (README:1487). Display
 * only, like every other label here: nothing the console writes reads this.
 */
export function priorityMeta(priority: TicketPriority): string {
  const level = priorityLevel(priority)

  return priority === "LOW" ? `${level} · low` : level
}

/** The draft's P map: the tone each level renders in. */
export const PRIORITY_TONES: Record<
  PriorityLevel,
  { color: string; background: string }
> = {
  P1: { color: "var(--neg)", background: "var(--neg-bg)" },
  P2: { color: "var(--warn)", background: "var(--warn-bg)" },
  P3: { color: "var(--txt3)", background: "var(--panel)" },
}

/** What a priority chip shows: its P-label and the tone that goes with it. */
export function priorityDisplay(priority: TicketPriority): {
  label: string
  color: string
  background: string
} {
  const level = priorityLevel(priority)

  return { label: level, ...PRIORITY_TONES[level] }
}

export type TicketMessage = {
  id: number
  side: "INSTITUTION" | "PLATFORM"
  author: string | null
  body: string
  /** Platform-only note. Never present in an institution's response. */
  isInternal: boolean
  createdAt: string | null
}

export type Ticket = {
  id: number
  reference: string
  subject: string
  category: string
  priority: TicketPriority
  status: TicketStatus
  raisedBy: string | null
  createdAt: string | null
  lastActivityAt: string | null
  messages?: TicketMessage[]
  // Platform-only fields
  institution?: string | null
  tenantId?: number
  assignedTo?: string | null
  assignedToId?: number | null
  raisedByEmail?: string | null
  firstRespondedAt?: string | null
  resolvedAt?: string | null

  /** How it reached us: the institution asked, or we noticed. */
  channel?: string | null

  /**
   * Assigned to a bare address with no staff account. Rendered in mono with
   * "by email · no staff account", because a name and an address are
   * different kinds of assignment.
   */
  assignedEmail?: string | null
  assignedAt?: string | null
  acceptedAt?: string | null

  /** Assigned but nobody has taken it on — the amber state. */
  awaitingAcceptance?: boolean

  /**
   * All derived from the clock. A stored breach flag needs a sweep to stay
   * true, and a sweep that stops leaves the queue claiming it is healthy.
   */
  slaBreached?: boolean
  slaMinutesRemaining?: number | null
  responseDueAt?: string | null
}

export type TicketQueue = {
  data: Ticket[]
  meta: {
    total: number
    currentPage: number
    lastPage: number
    openCount: number
    unassignedCount: number
  }
}

export const TICKET_CATEGORIES = [
  "GENERAL",
  "ACCESS",
  "BILLING",
  "DATA",
  "INTEGRATION",
  "BUG",
  "FEATURE_REQUEST",
] as const
