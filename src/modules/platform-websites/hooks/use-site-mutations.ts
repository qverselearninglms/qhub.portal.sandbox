"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"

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
 * THE REFUSAL COPY IS THE SERVER'S. `envelopeMessage` lifts the sentence out
 * of the error envelope and the fallback is used only when there is none. The
 * server owns the wording for an oversize photo, an SVG logo and a publish
 * refused by its own checklist, and a client-side guess would eventually
 * contradict it.
 */
function useSiteWrite<TArgs>(
  tenantId: number,
  act: (args: TArgs) => Promise<Site>,
  fallback: string
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: act,
    onSuccess: (site) => {
      queryClient.setQueryData(websiteKeys.site(tenantId), site)
    },
    onError: (error) => toast.error(envelopeMessage(error, fallback)),
  })
}

export function useSaveSettings(tenantId: number) {
  return useSiteWrite<SiteSettingsPayload>(
    tenantId,
    (body) => platformWebsitesService.saveSettings(tenantId, body),
    "Those settings could not be saved."
  )
}

export function useReorderSections(tenantId: number) {
  return useSiteWrite<ReadonlyArray<string>>(
    tenantId,
    (order) => platformWebsitesService.reorder(tenantId, order),
    "The sections could not be reordered."
  )
}

export function useSetSectionVisibility(tenantId: number) {
  return useSiteWrite<{ type: string; visible: boolean }>(
    tenantId,
    ({ type, visible }) =>
      platformWebsitesService.setVisibility(tenantId, type, visible),
    "That section could not be shown or hidden."
  )
}

export function useSaveSection(tenantId: number) {
  return useSiteWrite<{ type: string; data: Record<string, unknown> }>(
    tenantId,
    ({ type, data }) =>
      platformWebsitesService.saveSection(tenantId, type, data),
    "That section could not be saved."
  )
}

export function useUploadLogo(tenantId: number) {
  return useSiteWrite<File>(
    tenantId,
    (file) => platformWebsitesService.uploadLogo(tenantId, file),
    "That logo could not be uploaded."
  )
}

export function useRemoveLogo(tenantId: number) {
  return useSiteWrite<void>(
    tenantId,
    () => platformWebsitesService.removeLogo(tenantId),
    "That logo could not be removed."
  )
}

/**
 * Publishing, which is the one write behind its own grant (`sites.publish`).
 *
 * The fallback says "refused" rather than "failed": the commonest reason is
 * the server's own publish checklist, which is a refusal with a sentence, not
 * an error.
 */
export function usePublishSite(tenantId: number) {
  return useSiteWrite<void>(
    tenantId,
    () => platformWebsitesService.publish(tenantId),
    "This site could not be published."
  )
}

export function useCopyVersionToDraft(tenantId: number) {
  return useSiteWrite<number>(
    tenantId,
    (version) => platformWebsitesService.copyToDraft(tenantId, version),
    "That version could not be copied to the draft."
  )
}

/**
 * A section photo, which does NOT answer a site and so does not go through
 * `useSiteWrite`.
 *
 * It stores bytes and answers a path. The caller saves that path into the
 * section's `data` with `useSaveSection`, so the cache is updated by THAT
 * write and not by this one.
 */
export function useUploadPhoto(tenantId: number) {
  return useMutation({
    mutationFn: (file: File) =>
      platformWebsitesService.uploadPhoto(tenantId, file),
    onError: (error) =>
      toast.error(envelopeMessage(error, "That photo could not be uploaded.")),
  })
}
