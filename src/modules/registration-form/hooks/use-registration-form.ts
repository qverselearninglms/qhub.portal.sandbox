"use client"

import { useQuery } from "@tanstack/react-query"

import {
  registrationFormKeys,
  registrationFormService,
} from "../services/registration-form.service"

/**
 * The draft, the palette, the locked fields and the checklist — S9A.1.
 *
 * NO TENANT ARGUMENT. The builder's routes are tenant-host, so the host the
 * portal is already on decides whose form this is. A tenant id in the key
 * would be a second source of truth for something the request cannot vary.
 */
export function useRegistrationFormDraft() {
  return useQuery({
    queryKey: registrationFormKeys.draft(),
    queryFn: () => registrationFormService.draft(),
  })
}

/**
 * The live version and the public address, for the header's chip, button and
 * head line.
 *
 * SEPARATE FROM THE DRAFT so the header paints as soon as either lands: the
 * draft is the larger read and the chip does not wait on it.
 */
export function useRegistrationFormVersions() {
  return useQuery({
    queryKey: registrationFormKeys.versions(),
    queryFn: () => registrationFormService.versions(),
  })
}

/**
 * The admission-list count, for the one tab badge that has one.
 *
 * ITS OWN QUERY rather than a field on another read, so the badge can arrive
 * late without holding up the strip, and so S9A.8's own list read can share
 * nothing with it — the count is `meta.total` over the whole table, while
 * that tab's list is capped.
 */
export function useAdmissionListCount() {
  return useQuery({
    queryKey: registrationFormKeys.admissionListCount(),
    queryFn: () => registrationFormService.admissionListCount(),
  })
}
