import type { z } from "zod"

import type {
  CLAUSE_BLOCKS,
  CLAUSE_OWNERS,
  CLAUSE_STATES,
  GATEWAY_REFUSAL_CODES,
  GATEWAY_STATUSES,
  gatewayConfigSchema,
  gatewayProviderSchema,
  gatewayRowSchema,
  readinessClauseSchema,
  setGatewayRowSchema,
} from "@/modules/platform-gateway/schemas"

export type GatewayConfig = z.infer<typeof gatewayConfigSchema>
export type GatewayRow = z.infer<typeof gatewayRowSchema>
export type GatewayProvider = z.infer<typeof gatewayProviderSchema>
export type ReadinessClause = z.infer<typeof readinessClauseSchema>
export type SetGatewayRowPayload = z.infer<typeof setGatewayRowSchema>

export type GatewayStatus = (typeof GATEWAY_STATUSES)[number]
export type ClauseBlocks = (typeof CLAUSE_BLOCKS)[number]
export type ClauseState = (typeof CLAUSE_STATES)[number]
export type ClauseOwner = (typeof CLAUSE_OWNERS)[number]
export type GatewayRefusalCode = (typeof GATEWAY_REFUSAL_CODES)[number]
