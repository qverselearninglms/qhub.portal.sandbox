import apiClient from "@/lib/clients/apiClient"
import { setGatewayRowSchema } from "@/modules/platform-gateway/schemas"
import type {
  GatewayConfig,
  SetGatewayRowPayload,
} from "@/modules/platform-gateway/types"

const AUTH = { access_token: true } as const

/** `/api/v1` is already in the client's base URL (see global.config). */
const configPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/gateway-config`

/*
 * BOTH ROUTES ANSWER A BARE BODY — the controller returns
 * `response()->json($this->config->describe($tenant))` and nothing in the
 * `api` group wraps it, so there is no `{ data }` to unwrap here.
 */
export const platformGatewayService = {
  /** The whole card. Needs `infrastructure.read`. */
  getConfig: (tenantId: number): Promise<GatewayConfig> =>
    apiClient.get<GatewayConfig>(configPath(tenantId), AUTH),

  /**
   * Set one row. Needs `infrastructure.manage`.
   *
   * THE ENDPOINT ACCEPTS ONLY WHAT THE PLATFORM WRITES, which is a narrower
   * set than the card displays: of Global Pay's five rows it takes
   * `globalpay_public_key` and `globalpay_base_url`, and answers 422
   * INSTITUTION_OWNED_KEY for the other three because they are the school's
   * to write in its own settings. The payload is parsed on the way out, as
   * every outbound body in this estate's platform modules is.
   */
  setRow: (
    tenantId: number,
    key: string,
    payload: SetGatewayRowPayload
  ): Promise<GatewayConfig> =>
    apiClient.put<GatewayConfig, SetGatewayRowPayload>(
      `${configPath(tenantId)}/${key}`,
      setGatewayRowSchema.parse(payload),
      AUTH
    ),
}

export const platformGatewayKeys = {
  all: ["platform-gateway"] as const,
  config: (tenantId: number) =>
    [...platformGatewayKeys.all, "config", tenantId] as const,
}
