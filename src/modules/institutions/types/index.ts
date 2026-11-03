import type { z } from "zod"

import type {
  awardTypeSchema,
  provisioningProgressSchema,
  calendarUnitSchema,
  institutionSchema,
  institutionTypeSchema,
  programCategorySchema,
  regulatorSchema,
  provisionInstitutionSchema,
  updateInstitutionStatusSchema,
} from "@/modules/institutions/schemas"

export type Institution = z.infer<typeof institutionSchema>
export type ProvisionInstitutionPayload = z.infer<
  typeof provisionInstitutionSchema
>
export type UpdateInstitutionStatusPayload = z.infer<
  typeof updateInstitutionStatusSchema
>

export type InstitutionStatus = Institution["status"]

export type ProvisioningProgress = z.infer<typeof provisioningProgressSchema>

export type InstitutionListFilters = {
  status?: InstitutionStatus
  search?: string
  perPage?: number
}

export type InstitutionListResponse = {
  data: Institution[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

export type ProgramCategory = z.infer<typeof programCategorySchema>

/** What kind of institution this is — B160 §6, five keys per B161 §3. */
export type InstitutionType = z.infer<typeof institutionTypeSchema>
export type AwardType = z.infer<typeof awardTypeSchema>
export type Regulator = z.infer<typeof regulatorSchema>
export type CalendarUnit = z.infer<typeof calendarUnitSchema>
