"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"

import type { SaveAnEventDto, SetRequestFeesDto } from "../schemas/event.schema"
import { alumniService } from "../services/alumni.service"
import type { AlumniRequestStatus } from "../types"
import { alumniKeys } from "./query-keys"

/**
 * ===================================================================
 * EVERY MUTATION HERE SEEDS THE CACHE RATHER THAN ONLY INVALIDATING
 * ===================================================================
 * The server answers each of these writes with the WHOLE list — the queue, or
 * the three event splits — precisely so the console does not have to work out
 * which list a row now belongs in, or which verb it can now take. Throwing that
 * answer away and refetching would ask the same question twice and show the
 * officer a stale row in between.
 *
 * `invalidateQueries` is still called after the seed, so anything else holding
 * the key refreshes; the seed is what makes the screen correct immediately.
 */

// ── The registry's three verbs ───────────────────────────────────────────────

export function useAdvanceRequest() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      step,
    }: {
      id: number
      step: Extract<AlumniRequestStatus, "SENT" | "READY" | "COLLECTED">
    }) => alumniService.advanceRequest(id, step),

    onSuccess: (requests) => {
      qc.setQueryData(alumniKeys.requestQueue(), requests)
    },
  })
}

// ── The composer ────────────────────────────────────────────────────────────

export function useCreateEvent() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (dto: SaveAnEventDto) => alumniService.createEvent(dto),
    onSuccess: (card) => qc.setQueryData(alumniKeys.events(), card),
  })
}

export function useUpdateEvent() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: SaveAnEventDto }) =>
      alumniService.updateEvent(id, dto),
    onSuccess: (card) => qc.setQueryData(alumniKeys.events(), card),
  })
}

export function usePublishEvent() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => alumniService.publishEvent(id),
    onSuccess: (card) => qc.setQueryData(alumniKeys.events(), card),
  })
}

export function useDeleteDraft() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => alumniService.deleteDraft(id),
    onSuccess: (card) => qc.setQueryData(alumniKeys.events(), card),
  })
}

export function useCancelEvent() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => alumniService.cancelEvent(id),
    onSuccess: (card) => qc.setQueryData(alumniKeys.events(), card),
  })
}

export function useMarkRefunded() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({
      eventId,
      refundId,
    }: {
      eventId: number
      refundId: number
    }) => alumniService.markRefunded(eventId, refundId),
    onSuccess: (card) => qc.setQueryData(alumniKeys.events(), card),
  })
}

// ── Settings ────────────────────────────────────────────────────────────────

export function useSetRequestFees() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (dto: SetRequestFeesDto) => alumniService.setRequestFees(dto),
    onSuccess: (settings) => qc.setQueryData(alumniKeys.settings(), settings),
  })
}

export function useSwitchTier() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({ slug, open }: { slug: string; open: boolean }) =>
      alumniService.switchTier(slug, open),
    onSuccess: (settings) => qc.setQueryData(alumniKeys.settings(), settings),
  })
}
