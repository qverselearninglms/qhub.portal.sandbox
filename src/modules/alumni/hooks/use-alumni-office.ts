"use client"

import { useQuery } from "@tanstack/react-query"

import { alumniService } from "../services/alumni.service"
import { alumniKeys } from "./query-keys"

/** The registry's queue — the papers it is holding. */
export function useRequestQueue() {
  return useQuery({
    queryKey: alumniKeys.requestQueue(),
    queryFn: () => alumniService.listRequestQueue(),
  })
}

/** Every event the office has, in its three splits. */
export function useOfficeEvents() {
  return useQuery({
    queryKey: alumniKeys.events(),
    queryFn: () => alumniService.listEvents(),
  })
}

/** Directory default, request fees and the membership tiers, in one read. */
export function useAlumniSettings() {
  return useQuery({
    queryKey: alumniKeys.settings(),
    queryFn: () => alumniService.getSettings(),
  })
}
