"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"

import { operationsKeys } from "@/modules/platform-operations/services/operations.service"
import { platformLecturersService } from "@/modules/platform-lecturers/services/platform-lecturers.service"
import type {
  AddLecturerForm,
  InviteOutcome,
} from "@/modules/platform-lecturers/types"

/**
 * THE TWO KEYS ONE INVITE HAS TO REACH, and the reason this is worth a
 * docblock.
 *
 * `GET /platform/tenants/{id}/directory?kind=lecturers` is read by two
 * surfaces under two DIFFERENT key roots:
 *
 *  - the drawer's Teaching staff table, which keys inline as
 *    `["platform", "directory", tenantId, kind, search, …]` — its own search,
 *    segment and page are part of the entry;
 *  - the Programmes screen's COORDINATOR select, through
 *    `operationsKeys.directory` → `["platform-operations", "directory", …]`.
 *
 * The coordinator one is the whole point of §6d — an operator invites a
 * lecturer IN ORDER to go and pick them as a coordinator — so leaving it stale
 * would mean the invite worked and the select still said there was nobody to
 * choose, for as long as the cache held. The Faculties tab beside this one
 * records the identical hazard between its table and the programme dialog's
 * department picker.
 *
 * BOTH ARE PREFIX INVALIDATIONS, which is what makes them correct rather than
 * approximately correct: the table's key carries a search term and a page
 * number this hook has no business knowing, so matching on the first three
 * segments reaches every page of every filter for this school and nothing
 * belonging to another.
 */
function directoryKeys(tenantId: number) {
  return [
    ["platform", "directory", tenantId] as const,
    [...operationsKeys.all, "directory", tenantId] as const,
  ]
}

/**
 * §6d's one write — invite a school's first lecturer from the console.
 *
 * NO `onError` HERE. §6d draws the refusal into the card's own error slot and
 * the outcome as a toast, which are different channels for different moments,
 * so the surface decides — a hook-level toast would double every slotted
 * refusal.
 *
 * AND NO CACHE WRITE. The answer is one lecturer in the invite's own shape and
 * the table reads a paged directory row; splicing it in would mean knowing
 * which page it belongs on under the operator's current search. Re-reading is
 * the shape that cannot disagree with the server.
 */
export function useInviteLecturer(tenantId: number) {
  const queryClient = useQueryClient()

  return useMutation<InviteOutcome, unknown, AddLecturerForm>({
    mutationFn: (form) => platformLecturersService.invite(tenantId, form),
    onSuccess: () => {
      for (const queryKey of directoryKeys(tenantId)) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
  })
}
