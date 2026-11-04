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
    /**
     * The same two counts scoped to ONE school, or null when the read named
     * no school.
     *
     * The institution drawer draws "{N} open · {M} resolved" for one
     * institution (`dTixNote`, MI:8184). `openCount` and `resolvedCount`
     * beside this are the whole ESTATE's by design — the queue's tabs,
     * subtitle and stats each draw one — so the drawer cannot reuse them
     * without printing the estate's numbers on one school's tab.
     *
     * Optional, so a console deployed ahead of the API falls back to its
     * page-local count rather than losing the read.
     */
    tenantOpenCount?: number | null
    tenantResolvedCount?: number | null
    unassignedCount: number
  }
}

/**
 * PAYMENTS and INSTALMENTS join at B126 §7, which admits the bursary to
 * support and names the categories they work in: "Billing · Payments ·
 * Instalments · Other".
 *
 * In the API's order (App\Models\Central\Ticket::CATEGORIES), because both
 * sides validate against the same list and a reader comparing them should not
 * have to sort first.
 *
 * "Other" is GENERAL, the existing catch-all. Not renamed: every ticket ever
 * raised holds it, so a rename is a fleet-wide data migration to change a word
 * the chip row can label however it is drawn.
 */
export const TICKET_CATEGORIES = [
  "GENERAL",
  "ACCESS",
  "BILLING",
  "PAYMENTS",
  "INSTALMENTS",
  "DATA",
  "INTEGRATION",
  "BUG",
  "FEATURE_REQUEST",
] as const

/**
 * The four a bursary officer works in — B126 §7, in its order.
 *
 * A SUBSET, not a separate list: each member is a TICKET_CATEGORIES value, so
 * a category renamed on one side cannot drift here, and the type below fails
 * the build rather than offering a chip the API refuses.
 */
export const BURSARY_TICKET_CATEGORIES = [
  "BILLING",
  "PAYMENTS",
  "INSTALMENTS",
  "GENERAL",
] as const satisfies readonly (typeof TICKET_CATEGORIES)[number][]

/**
 * What each chip says. "Other" is the one that differs from its stored value,
 * for the reason above; the rest are their own names in sentence case.
 */
export const BURSARY_CATEGORY_LABELS: Record<
  (typeof BURSARY_TICKET_CATEGORIES)[number],
  string
> = {
  BILLING: "Billing",
  PAYMENTS: "Payments",
  INSTALMENTS: "Instalments",
  GENERAL: "Other",
}
