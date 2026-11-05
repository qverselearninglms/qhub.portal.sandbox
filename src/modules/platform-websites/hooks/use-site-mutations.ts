"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { platformWebsitesService } from "../services/platform-websites.service"
import type { Site, SiteSettingsPayload } from "../types"

import { websiteKeys } from "./query-keys"

/**
 * Every write the builder makes, each replacing the cached site with the
 * answer rather than invalidating it.
 *
 * ===================================================================
 * WHY `setQueryData` AND NOT `invalidateQueries`
 * ===================================================================
 * Each of these routes ends `return $this->show($tenant)`, so the response IS
 * the new state. An invalidate would discard it, re-fetch, and leave one frame
 * drawing the pre-write draft — which on a reorder is visible as the rows
 * snapping back before settling. Writing the answer in is both correct and
 * the only way the arrows feel like they moved something.
 *
 * THE REFUSAL COPY IS THE SERVER'S. `writeFailure` lifts the sentence out of
 * the error envelope and falls back only when there is none. The server owns
 * the wording for an oversize photo, an SVG logo and a publish refused by its
 * own checklist, and a client-side guess would eventually contradict it.
 *
 * B144 §A1 TOOK THE EIGHT FALLBACKS AWAY — one per verb, each a sentence
 * nobody drew ("Those settings could not be saved.", "The sections could not
 * be reordered."). An unworded failure now says §A1's one sentence, so this
 * factory no longer takes a `fallback` at all.
 */
function useSiteWrite<TArgs>(
  tenantId: number,
  act: (args: TArgs) => Promise<Site>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (site) => {
      queryClient.setQueryData(websiteKeys.site(tenantId), site)
    },
    onError: (error) => toast.error(writeFailure(error)),
  })
}

export function useSaveSettings(tenantId: number) {
  return useSiteWrite<SiteSettingsPayload>(tenantId, (body) =>
    platformWebsitesService.saveSettings(tenantId, body)
  )
}

export function useReorderSections(tenantId: number) {
  return useSiteWrite<ReadonlyArray<string>>(tenantId, (order) =>
    platformWebsitesService.reorder(tenantId, order)
  )
}

export function useSetSectionVisibility(tenantId: number) {
  return useSiteWrite<{ type: string; visible: boolean }>(
    tenantId,
    ({ type, visible }) =>
      platformWebsitesService.setVisibility(tenantId, type, visible)
  )
}

export function useSaveSection(tenantId: number) {
  return useSiteWrite<{ type: string; data: Record<string, unknown> }>(
    tenantId,
    ({ type, data }) =>
      platformWebsitesService.saveSection(tenantId, type, data)
  )
}

export function useUploadLogo(tenantId: number) {
  return useSiteWrite<File>(tenantId, (file) =>
    platformWebsitesService.uploadLogo(tenantId, file)
  )
}

export function useRemoveLogo(tenantId: number) {
  return useSiteWrite<void>(tenantId, () =>
    platformWebsitesService.removeLogo(tenantId)
  )
}

/**
 * Publishing, which is the one write behind its own grant (`sites.publish`).
 *
 * ITS FALLBACK USED TO SAY "refused" rather than "failed", because the
 * commonest reason is the server's own publish checklist — a refusal with a
 * sentence of its own. B144 §A1 keeps that: `writeFailure` asks for the
 * server's words first and only an unworded failure reaches §A1's sentence.
 */
export function usePublishSite(tenantId: number) {
  return useSiteWrite<void>(tenantId, () =>
    platformWebsitesService.publish(tenantId)
  )
}

export function useCopyVersionToDraft(tenantId: number) {
  return useSiteWrite<number>(tenantId, (version) =>
    platformWebsitesService.copyToDraft(tenantId, version)
  )
}

/**
 * The key every photo upload runs under, so `useIsMutating` can answer "is
 * any photo in flight" from anywhere in the builder.
 *
 * B137 §2(c) disables PUBLISH while one is — and Publish lives in the shell
 * while the uploads happen inside the inspector, two components apart. The
 * alternative was lifting the mutation to the shell and threading its state
 * down through the section list; a key is the same fact, read where it is
 * needed, and it keeps counting correctly when two fields upload at once
 * ("each upload is independent").
 */
export const photoUploadKey = ["platform", "site", "photo"] as const

/**
 * A section photo, which does NOT answer a site and so does not go through
 * `useSiteWrite`.
 *
 * It stores bytes and answers a path. The caller saves that path into the
 * section's `data` with `useSaveSection`, so the cache is updated by THAT
 * write and not by this one.
 *
 * AND IT DOES NOT TOAST. Every other write on this screen answers a refusal
 * through sonner, and this one did too — but B137 §2(c) puts this refusal in
 * the FIELD: "the slot clears and shows the server's refusal sentence". A
 * toast as well would say it twice, and the toast is the half that disappears
 * while the empty slot stays. The caller composes the sentence with
 * `writeFailure(error, PHOTO_UPLOAD_FAILED)`, which is the same wording this
 * line produced.
 */
export function useUploadPhoto(tenantId: number) {
  return useMutation({
    mutationKey: photoUploadKey,
    mutationFn: (file: File) =>
      platformWebsitesService.uploadPhoto(tenantId, file),
  })
}
