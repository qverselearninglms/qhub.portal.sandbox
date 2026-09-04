import apiClient from "@/lib/clients/apiClient"
import type { TicketPriority, TicketStatus } from "@/modules/portal/seed"

/**
 * Support tickets, as an institution sees them.
 *
 * Served on the institution's own host, so the tenant comes from the request
 * and is never named by the client. Tickets themselves live in the central
 * database — this is the one place a tenant-hosted request writes there.
 *
 * The list endpoint strips messages; only the single-ticket read carries a
 * thread. That is why opening a ticket is a second request rather than an
 * expansion of something already fetched.
 */

export type WireTicketMessage = {
  id: number
  side: string
  author: string
  body: string
  isInternal: boolean
  createdAt: string | null
}

export type WireTicket = {
  id: number
  reference: string
  subject: string
  category: string
  priority: TicketPriority
  status: TicketStatus
  raisedBy: string
  createdAt: string | null
  lastActivityAt: string | null
  /** Absent on the list endpoint, present on a single read. */
  messages?: WireTicketMessage[]
}

/** Every one of these is authenticated; apiClient attaches the bearer only
 *  for requests that ask for it. */
const AUTH = { access_token: true } as const

export const supportApi = {
  list: () =>
    apiClient
      .get<{ data: WireTicket[] }>("/support/tickets", AUTH)
      .then((r) => r.data ?? []),

  show: (id: number) =>
    apiClient
      .get<{ data: WireTicket }>(`/support/tickets/${id}`, AUTH)
      .then((r) => r.data),

  raise: (payload: { subject: string; body: string; category?: string }) =>
    apiClient
      .post<{ data: WireTicket }>("/support/tickets", payload, AUTH)
      .then((r) => r.data),

  reply: (id: number, body: string) =>
    apiClient
      .post<{
        data: WireTicket
      }>(`/support/tickets/${id}/reply`, { body }, AUTH)
      .then((r) => r.data),
}

export const supportQueryOptions = {
  tickets: () => ({
    queryKey: ["support", "tickets"] as const,
    queryFn: () => supportApi.list(),
  }),
  ticket: (id: number) => ({
    queryKey: ["support", "tickets", id] as const,
    queryFn: () => supportApi.show(id),
  }),
}
