import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  platformGatewayKeys,
  platformGatewayService,
} from "@/modules/platform-gateway/services/platform-gateway.service"
import type { SetGatewayRowPayload } from "@/modules/platform-gateway/types"

/**
 * One school's gateway card.
 *
 * `Number.isFinite` rather than a truthiness check, for the same reason
 * `useTenantStatements` uses it: tenant 0 is not a tenant, and NaN from a
 * route segment that was never a number is the case that actually occurs.
 */
export function useTenantGatewayConfig(tenantId: number, enabled = true) {
  return useQuery({
    queryKey: platformGatewayKeys.config(tenantId),
    queryFn: () => platformGatewayService.getConfig(tenantId),
    enabled: enabled && Number.isFinite(tenantId),
  })
}

type SetRowAct = {
  tenantId: number
  key: string
  payload: SetGatewayRowPayload
}

/**
 * Write one row and take the card back.
 *
 * THE RESPONSE IS THE WHOLE CARD, so the write seeds the cache rather than
 * only invalidating it: a readiness clause can change state because of a row
 * two cards away, and re-reading is the only way a surface learns that. The
 * invalidate stays as well, because `setQueryData` does not wake a query
 * that was never mounted.
 */
export function useSetGatewayRow() {
  const client = useQueryClient()

  return useMutation({
    mutationFn: ({ tenantId, key, payload }: SetRowAct) =>
      platformGatewayService.setRow(tenantId, key, payload),
    onSuccess: (config, { tenantId }) => {
      client.setQueryData(platformGatewayKeys.config(tenantId), config)
      void client.invalidateQueries({
        queryKey: platformGatewayKeys.config(tenantId),
      })
    },
  })
}
