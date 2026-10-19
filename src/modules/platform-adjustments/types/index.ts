import type { z } from "zod"

import type {
  DISCOUNT_MODES,
  WAIVER_KINDS,
  WAIVER_PERCENTS,
  DELETE_OUTCOMES,
  deleteDiscountCodeResultSchema,
  admissionStudentSchema,
  adjustmentLogEntrySchema,
  discountCodeSchema,
  feeOptionSchema,
  grantWaiverSchema,
  issueDiscountCodeSchema,
  switchDiscountCodeSchema,
  waiverSchema,
} from "@/modules/platform-adjustments/schemas"

export type Waiver = z.infer<typeof waiverSchema>
export type FeeOption = z.infer<typeof feeOptionSchema>
export type AdjustmentLogEntry = z.infer<typeof adjustmentLogEntrySchema>
export type AdmissionStudent = z.infer<typeof admissionStudentSchema>
export type DiscountCode = z.infer<typeof discountCodeSchema>
export type DeleteDiscountCodeResult = z.infer<
  typeof deleteDiscountCodeResultSchema
>
export type DeleteOutcome = (typeof DELETE_OUTCOMES)[number]
export type GrantWaiverPayload = z.infer<typeof grantWaiverSchema>
export type IssueDiscountCodePayload = z.infer<typeof issueDiscountCodeSchema>
export type SwitchDiscountCodePayload = z.infer<typeof switchDiscountCodeSchema>

export type WaiverKind = (typeof WAIVER_KINDS)[number]
export type WaiverPercent = (typeof WAIVER_PERCENTS)[number]
export type DiscountMode = (typeof DISCOUNT_MODES)[number]
