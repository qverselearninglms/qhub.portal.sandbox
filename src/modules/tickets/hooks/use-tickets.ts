"use client"

import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"

import {
  institutionSupportService,
  platformTicketsService,
  ticketKeys,
  type AssignTicketPayload,
  type BulkTicketAction,
  type BulkTicketResult,
  type LogTicketPayload,
  type TicketQueueParams,
} from "@/modules/tickets/services/tickets.service"
import { errorMessage } from "@/lib/api-error"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"

/**
 * Whether a queue request only turns the page of the one before it: the same
 * filters, a different page or page size.
 */
export function isPageTurn(
  previousKey: readonly unknown[] | undefined,
  params: TicketQueueParams
): boolean {
  const previous = previousKey?.[2]

  if (previous === null || typeof previous !== "object") return false

  const view = (p: TicketQueueParams) => {
    const { page: _page, perPage: _perPage, ...filters } = p

    return JSON.stringify(Object.entries(filters).sort())
  }

  return view(previous as TicketQueueParams) === view(params)
}

export function useTicketQueue(params: TicketQueueParams = {}) {
  return useQuery({
    queryKey: ticketKeys.queue(params),
    queryFn: () => platformTicketsService.queue(params),
    // Turning a page keeps the page being left on screen until the next
    // lands, rather than blanking the rows and the pager between. Only a page
    // turn: another tab or institution must never show the last one's rows.
    placeholderData: (previous, previousQuery) =>
      isPageTurn(previousQuery?.queryKey, params) ? previous : undefined,
    // A support queue is only useful if it is current.
    refetchInterval: 60_000,
  })
}

/**
 * Who a ticket may be handed to, and the rule about who may ask.
 *
 * Gated on tickets.manage rather than team.read: the seeded SUPPORT role —
 * the one that works the queue — holds the first and not the second, so
 * asking GET /platform/team earned it a 403 and an empty Assign dialog. This
 * route answers the same question with less in it, under the permission the
 * assignment itself needs.
 *
 * A refusal is not retried. A 403 here is an answer, not a transport failure:
 * asking three more times cannot change it, and the dialog already has a path
 * that works without a directory — type the full address.
 */
export function ticketAssigneesQuery(canManageTickets: boolean) {
  return queryOptions({
    queryKey: ticketKeys.assignees(),
    queryFn: () => platformTicketsService.assignees(),
    enabled: canManageTickets,
    retry: false,
  })
}

/**
 * The assignee directory for the dialogs that hand a ticket over.
 *
 * The permission test lives here rather than at each call site, so the two
 * dialogs cannot drift apart about who is allowed to see the list.
 */
export function useTicketAssignees() {
  const { can } = usePlatformPermissions()

  return useQuery(ticketAssigneesQuery(can("tickets.manage")))
}

export function usePlatformTicket(id: number) {
  return useQuery({
    queryKey: ticketKeys.detail(id),
    queryFn: () => platformTicketsService.show(id),
    enabled: Number.isFinite(id) && id > 0,
  })
}

export function useReplyToTicket(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      body,
      isInternal,
      attachments,
    }: {
      body: string
      isInternal: boolean
      /** The composer's chips, sent with the message rather than after it. */
      attachments?: File[]
    }) => platformTicketsService.reply(id, body, isInternal, attachments ?? []),
    onSuccess: (_ticket, variables) => {
      toast.success(variables.isInternal ? "Note added" : "Reply sent")
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not send that", {
        description: errorMessage(error, "Try again."),
      }),
  })
}

export function useLogTicketForTenant() {
  const queryClient = useQueryClient()

  return useMutation({
    // The payload logTicketPayload builds, not a looser shape of it: the
    // priority here is the stored enum, so a caller cannot hand a P-label to
    // a mutation that only the API can refuse.
    mutationFn: (payload: LogTicketPayload) =>
      platformTicketsService.logForTenant(payload),
    onSuccess: () => {
      toast.success("Ticket logged")
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not log that ticket", {
        description: errorMessage(error, "Nothing was created."),
      }),
  })
}

/**
 * The toast after a bulk action, or null when the action reports elsewhere.
 *
 * Resolve has none: its result is the banner above the queue, which names the
 * ticket that was not resolved and why — a toast would vanish before anyone
 * read which one it was. Assign to me still says what actually happened.
 * "Done" on a batch where four of twenty were skipped is a lie the operator
 * finds out about later.
 */
export function bulkActionToast(
  action: BulkTicketAction,
  result: BulkTicketResult
): string | null {
  if (action === "resolve") return null

  return result.failed.length > 0
    ? `${result.applied} updated · ${result.failed.length} skipped`
    : `${result.applied} updated`
}

export function useBulkTicketAction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      ticketIds,
      action,
    }: {
      ticketIds: number[]
      action: BulkTicketAction
    }) => platformTicketsService.bulk(ticketIds, action),
    onSuccess: (result, variables) => {
      const message = bulkActionToast(variables.action, result)

      if (message !== null) toast.success(message)

      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not apply that to the selection", {
        description: errorMessage(error, "Nothing was changed."),
      }),
  })
}

export function useAcceptTicket(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => platformTicketsService.accept(id),
    onSuccess: () => {
      toast.success("Ticket accepted")
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not accept that ticket", {
        description: errorMessage(error, "Try again."),
      }),
  })
}

/**
 * Hand the ticket to somebody.
 *
 * The note travels with the assignment rather than as a second write: one
 * request either assigns and records why, or does neither. Two would leave a
 * ticket whose thread says it moved when it did not.
 */
export function useAssignTicket(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: AssignTicketPayload) =>
      platformTicketsService.assign(id, payload),
    onSuccess: () => {
      toast.success("Ticket assigned")
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not assign that ticket", {
        description: errorMessage(error, "Nothing was changed."),
      }),
  })
}

export function useUnassignTicket(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => platformTicketsService.unassign(id),
    onSuccess: () => {
      toast.success("Ticket unassigned")
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not unassign that ticket", {
        description: errorMessage(error, "Nothing was changed."),
      }),
  })
}

export function useUpdateTicket(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: {
      status?: string
      priority?: string
      assignedTo?: number | null
    }) => platformTicketsService.update(id, payload),
    onSuccess: () => {
      toast.success("Ticket updated")
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not update the ticket", {
        description: errorMessage(error, "The change was not applied."),
      }),
  })
}

// --- Institution side -------------------------------------------------------

export function useMyTickets() {
  return useQuery({
    queryKey: ticketKeys.mine(),
    queryFn: () => institutionSupportService.list(),
  })
}

export function useMyTicket(id: number) {
  return useQuery({
    queryKey: ticketKeys.detail(id),
    queryFn: () => institutionSupportService.show(id),
    enabled: Number.isFinite(id) && id > 0,
  })
}

export function useRaiseTicket() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: {
      subject: string
      category: string
      body: string
    }) => institutionSupportService.raise(payload),
    onSuccess: (ticket) => {
      toast.success(`Ticket ${ticket.reference} raised`, {
        description: "Our team will respond here.",
      })
      queryClient.invalidateQueries({ queryKey: ticketKeys.all })
    },
    onError: (error) =>
      toast.error("Could not raise that ticket", {
        description: errorMessage(error, "Try again."),
      }),
  })
}

export function useReplyToMyTicket(id: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: string) => institutionSupportService.reply(id, body),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ticketKeys.all }),
    onError: (error) =>
      toast.error("Could not send that reply", {
        description: errorMessage(error, "Try again."),
      }),
  })
}
