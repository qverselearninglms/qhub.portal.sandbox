import apiClient from "@/lib/clients/apiClient"
import {
  PRIORITY_TO_ENUM,
  type PriorityLevel,
  type Ticket,
  type TicketPriority,
  type TicketQueue,
} from "@/modules/tickets/types"

const AUTH = { access_token: true } as const

/** POST /platform/tickets/log, in the names and values the API validates. */
export type LogTicketPayload = {
  tenantId: number
  subject: string
  body: string
  priority?: TicketPriority
  category?: string
  assignedTo?: number
  assignedEmail?: string
}

/**
 * Whether the typed address wins the assignee.
 *
 * The draft's rule, in one place: an address with an "@" in it beats a picked
 * colleague, and while it does, no pill shows as chosen. The form and the
 * payload have to agree about that — a dialog showing a pill as chosen while
 * the request carries the address is the same bug twice.
 */
export function emailWins(assignedEmail: string): boolean {
  return assignedEmail.trim().indexOf("@") > 0
}

/**
 * The Log ticket form as the API accepts it.
 *
 * The priority goes out as the stored enum, never the P-label the form shows.
 * A typed address wins over a picked colleague — the same rule the draft
 * draws and the API applies — so only the winner is sent. Unassigned sends
 * neither: the ticket lands in the grab queue.
 */
export function logTicketPayload(form: {
  tenantId: number
  subject: string
  body: string
  priority: PriorityLevel
  assignedTo: number | null
  assignedEmail: string
}): LogTicketPayload {
  const payload: LogTicketPayload = {
    tenantId: form.tenantId,
    subject: form.subject.trim(),
    body: form.body.trim(),
    priority: PRIORITY_TO_ENUM[form.priority],
  }

  const email = form.assignedEmail.trim()

  if (emailWins(email)) {
    payload.assignedEmail = email
  } else if (form.assignedTo !== null) {
    payload.assignedTo = form.assignedTo
  }

  return payload
}

/**
 * The reply as it goes on the wire, in whichever encoding the files decide.
 *
 * With no attachments it stays JSON — the shipped path, unchanged. With them
 * it has to be multipart: that is the only way a file reaches PHP, and
 * PlatformTicketController::reply reads them straight off `attachments[]`.
 *
 * `isInternal` goes out as "1"/"0", never "true"/"false". Every multipart
 * field arrives at PHP as a string and the controller casts it with `(bool)`,
 * under which the string "false" is TRUE — a reply meant for the institution
 * would be filed as an internal note nobody there ever sees. "0" casts false,
 * which is the only encoding of the two that survives the cast.
 */
export function replyBody(input: {
  body: string
  isInternal: boolean
  attachments: File[]
}): FormData | { body: string; isInternal: boolean } {
  if (input.attachments.length === 0) {
    return { body: input.body, isInternal: input.isInternal }
  }

  const form = new FormData()

  form.append("body", input.body)
  form.append("isInternal", input.isInternal ? "1" : "0")
  // The array name the validator expects: `attachments` / `attachments.*`.
  input.attachments.forEach((file) => form.append("attachments[]", file))

  return form
}

/** POST /platform/tickets/{id}/assign, in the names the API validates. */
export type AssignTicketPayload = {
  assignedTo?: number
  assignedEmail?: string
  note?: string
}

/**
 * Who gets the ticket, and the note the assignment leaves on the thread.
 *
 * The draft commits as soon as a row is picked and writes an internal note
 * saying who now has it (MI:5168-5170) — "Assigned to {name}." — rather
 * than asking anyone to type one. TicketService::assign files `note` as an
 * internal message, so the note the draft draws is the note the API stores,
 * and the README's "assign-to-staff (with note)" is that note.
 *
 * A typed address is assigned as an address: the same split Log ticket sends
 * by, because a colleague and a bare email are different kinds of assignment
 * and the API stores them in different columns.
 */
export function assignTicketPayload(
  pick: { assignedTo: number; name: string } | { assignedEmail: string }
): AssignTicketPayload {
  if ("assignedEmail" in pick) {
    const email = pick.assignedEmail.trim()

    return { assignedEmail: email, note: `Assigned to ${email}.` }
  }

  return { assignedTo: pick.assignedTo, note: `Assigned to ${pick.name}.` }
}

export type BulkTicketAction = "assign_to_me" | "resolve"

/** A ticket the batch did not act on, named so the operator can find it. */
export type BulkTicketFailure = {
  id: number
  reference: string
  /** The API's refusal, as it would have said it for that ticket alone. */
  reason: string
}

/**
 * POST /platform/tickets/bulk, as TicketService::bulk returns it.
 *
 * Tickets that no longer exist appear in neither list.
 */
export type BulkTicketResult = {
  applied: number
  failed: BulkTicketFailure[]
}

/**
 * GET /platform/tickets: one filtered view of the queue, one page of it.
 *
 * The API pages the queue (25 a page when no perPage is sent), so a caller
 * that sends no page only ever sees the first page.
 */
export type TicketQueueParams = {
  /** "active" for OPEN and PENDING together, or one stored status. */
  status?: string
  /** Nobody has it: no colleague and no bare address. */
  assignedTo?: "unassigned"
  /** Open, never answered, and past its response target. */
  sla?: "breaching"
  tenantId?: number
  search?: string
  page?: number
  perPage?: number
}

/**
 * The queue as the API returns it, with the estate-wide counts the queue's
 * tabs, subtitle and stats draw.
 *
 * The counts past unassignedCount are optional: an API from before they were
 * added does not send them, and a count that was not sent renders as "—",
 * never as zero.
 */
export type TicketQueuePage = {
  data: Ticket[]
  meta: TicketQueue["meta"] & {
    breachingCount?: number
    p1Count?: number
    resolvedCount?: number
    allCount?: number
    /** Opened since midnight WAT — the Open stat's drawn note. */
    openedTodayCount?: number
  }
}

/**
 * A person a ticket can be handed to, as GET /platform/tickets/assignees
 * returns them.
 *
 * Narrower than the team directory on purpose. {id, username, email} is all
 * "who can I give this to" needs; it carries no roles, no last-seen and no
 * invitation state, which is what makes it safe to hand to tickets.manage
 * where team.read is refused. Nothing here names a role, so the surfaces that
 * draw one show the unmeasured dash rather than a guess.
 */
export type TicketAssignee = {
  id: number
  username: string
  email: string
}

/** The platform team's queue across every institution. */
export const platformTicketsService = {
  queue: (params: TicketQueueParams = {}) =>
    apiClient.get<TicketQueuePage>("/platform/tickets", { ...AUTH, params }),

  show: async (id: number): Promise<Ticket> =>
    (await apiClient.get<{ data: Ticket }>(`/platform/tickets/${id}`, AUTH))
      .data,

  /**
   * Who this console may hand a ticket to.
   *
   * The other staff directory, GET /platform/team, is gated on team.read,
   * which PlatformRbacSeeder.php:115-126 does not grant SUPPORT — the role
   * that actually works the queue. So the assignee list has a route of its
   * own under tickets.manage: holding the permission that assigns a ticket is
   * what earns the list of people to assign it to. The API returns active
   * accounts only; a deactivated one cannot sign in to pick the thread up.
   */
  assignees: async (): Promise<TicketAssignee[]> =>
    (
      await apiClient.get<{ data: TicketAssignee[] }>(
        "/platform/tickets/assignees",
        AUTH
      )
    ).data,

  /**
   * Answer the institution, or leave a note only the platform team reads.
   *
   * Files ride with the message rather than being uploaded beside it: an
   * attachment belongs to what was said in the same breath, and an internal
   * note's files inherit that note's invisibility for free.
   *
   * A reply carrying files gets the upload budget operations.service.ts uses,
   * not the client's 10s default: the API takes up to ATTACHMENT_MAX_FILES (5)
   * of ATTACHMENT_MAX_BYTES (10MB) each, and one 3MB screenshot on a domestic
   * uplink already needs longer than ten seconds. Aborting mid-upload reads to
   * the operator as "could not send" with the reply still in the box.
   */
  reply: async (
    id: number,
    body: string,
    isInternal: boolean,
    attachments: File[] = []
  ): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, ReturnType<typeof replyBody>>(
        `/platform/tickets/${id}/reply`,
        replyBody({ body, isInternal, attachments }),
        attachments.length > 0 ? { ...AUTH, timeout: 120_000 } : AUTH
      )
    ).data,

  /**
   * Log a ticket against an institution on their behalf.
   *
   * For issues staff spot before the institution reports them. Recorded as
   * channel PLATFORM so the queue can tell "they asked us" from "we noticed".
   */
  logForTenant: async (
    // Built by logTicketPayload, which is the only thing that turns a P-label
    // into a priority the API stores. Typed as the payload all the way up, so
    // "P1" cannot reach the wire again.
    payload: LogTicketPayload
  ): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, typeof payload>(
        "/platform/tickets/log",
        payload,
        AUTH
      )
    ).data,

  /**
   * Act on a selection at once.
   *
   * Reports partial success rather than failing the batch — one ticket
   * someone else already resolved should not stop the other nineteen.
   */
  bulk: async (
    ticketIds: number[],
    action: BulkTicketAction
  ): Promise<BulkTicketResult> =>
    (
      await apiClient.post<
        { data: BulkTicketResult },
        { ticketIds: number[]; action: BulkTicketAction }
      >("/platform/tickets/bulk", { ticketIds, action }, AUTH)
    ).data,

  /** Take a ticket on. tickets.read is enough — accepting is not managing. */
  accept: async (id: number): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, Record<string, never>>(
        `/platform/tickets/${id}/accept`,
        {},
        AUTH
      )
    ).data,

  /**
   * Hand the ticket to a colleague, or to an address with no staff account.
   *
   * Assigning clears the acceptance: whoever it lands on has not taken it on
   * yet, which is the amber "NOT ACCEPTED YET" state the queue draws.
   */
  assign: async (id: number, payload: AssignTicketPayload): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, AssignTicketPayload>(
        `/platform/tickets/${id}/assign`,
        payload,
        AUTH
      )
    ).data,

  /** Back to the grab queue: no colleague, no address, nobody expected. */
  unassign: async (id: number): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, Record<string, never>>(
        `/platform/tickets/${id}/unassign`,
        {},
        AUTH
      )
    ).data,

  update: async (
    id: number,
    payload: { status?: string; priority?: string; assignedTo?: number | null }
  ): Promise<Ticket> =>
    (
      await apiClient.patch<{ data: Ticket }, typeof payload>(
        `/platform/tickets/${id}`,
        payload,
        AUTH
      )
    ).data,
}

/**
 * Support as an institution sees it. Served from the institution's own host, so
 * no tenant is named — the API resolves it from the request.
 */
export const institutionSupportService = {
  list: async (): Promise<Ticket[]> =>
    (await apiClient.get<{ data: Ticket[] }>("/support/tickets", AUTH)).data,

  show: async (id: number): Promise<Ticket> =>
    (await apiClient.get<{ data: Ticket }>(`/support/tickets/${id}`, AUTH))
      .data,

  raise: async (payload: {
    subject: string
    category: string
    body: string
  }): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, typeof payload>(
        "/support/tickets",
        payload,
        AUTH
      )
    ).data,

  reply: async (id: number, body: string): Promise<Ticket> =>
    (
      await apiClient.post<{ data: Ticket }, { body: string }>(
        `/support/tickets/${id}/reply`,
        { body },
        AUTH
      )
    ).data,
}

export const ticketKeys = {
  all: ["tickets"] as const,
  queue: (params: object) => [...ticketKeys.all, "queue", params] as const,
  detail: (id: number) => [...ticketKeys.all, "detail", id] as const,
  mine: () => [...ticketKeys.all, "mine"] as const,
  assignees: () => [...ticketKeys.all, "assignees"] as const,
}
