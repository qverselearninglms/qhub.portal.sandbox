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

/** The platform team's queue across every institution. */
export const platformTicketsService = {
  queue: (params: TicketQueueParams = {}) =>
    apiClient.get<TicketQueuePage>("/platform/tickets", { ...AUTH, params }),

  show: async (id: number): Promise<Ticket> =>
    (await apiClient.get<{ data: Ticket }>(`/platform/tickets/${id}`, AUTH))
      .data,

  reply: async (
    id: number,
    body: string,
    isInternal: boolean
  ): Promise<Ticket> =>
    (
      await apiClient.post<
        { data: Ticket },
        { body: string; isInternal: boolean }
      >(`/platform/tickets/${id}/reply`, { body, isInternal }, AUTH)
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
}
