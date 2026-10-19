import { errorCode, serverWords } from "@/lib/api-error"
import { GATEWAY_REFUSAL_CODES } from "@/modules/platform-gateway/schemas"
import type { GatewayRefusalCode } from "@/modules/platform-gateway/types"

const KNOWN = new Set<string>(GATEWAY_REFUSAL_CODES)

export type GatewayRefusal = {
  code: GatewayRefusalCode
  message: string | null
}

/** Whether a string is one of this module's refusal codes. */
export function isGatewayRefusalCode(
  code: string | null
): code is GatewayRefusalCode {
  return code !== null && KNOWN.has(code)
}

/**
 * Narrow anything thrown by the service to a typed gateway refusal.
 *
 * Null for everything else, so a caller can switch exhaustively on what it
 * gets and fall through to its generic handling otherwise.
 *
 * THE CODES ARE THE SERVER'S OWN STRINGS, read off the controller rather
 * than off a ruling or a canvas. A misspelt code here is a NO-OP, not an
 * error — the narrowing simply answers null and the surface shows its
 * generic line — which is how three bursary codes in the settlements module
 * shipped wrong and stayed wrong through a test that agreed with them.
 */
export function gatewayRefusal(error: unknown): GatewayRefusal | null {
  const code = errorCode(error)

  if (!isGatewayRefusalCode(code)) return null

  return { code, message: serverWords(error) }
}
