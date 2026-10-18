import { errorCode, serverWords } from "@/lib/api-error"
import { SETTLEMENT_REFUSAL_CODES } from "@/modules/platform-settlements/schemas"
import type { SettlementRefusalCode } from "@/modules/platform-settlements/types"

/**
 * A refusal this module recognises: the code to switch on, and the sentence
 * the server composed for the operator.
 *
 * `message` is null when the refusal carried no words. It is deliberately not
 * filled with a fallback here: the API composes these sentences and clients
 * render them verbatim, so a client-authored line for a wordless refusal
 * would be copy nobody drew. A caller that has a drawn fallback supplies it.
 */
export type SettlementRefusal = {
  code: SettlementRefusalCode
  message: string | null
}

const KNOWN: ReadonlySet<string> = new Set(SETTLEMENT_REFUSAL_CODES)

/** Whether a string is one of this module's refusal codes. */
export function isSettlementRefusalCode(
  code: string | null
): code is SettlementRefusalCode {
  return code !== null && KNOWN.has(code)
}

/**
 * Narrow anything thrown by the service to a typed settlement refusal.
 *
 * Null for everything else — a network failure, a 500, a refusal from some
 * other part of the API — so a caller can switch exhaustively on the code it
 * gets back and fall through to its generic handling otherwise.
 *
 * Reads the envelope through `@/lib/api-error` rather than re-parsing the
 * body: `apiClient` normalises every failure into `ApiClientError`, and that
 * module is the one copy of how to read one.
 */
export function settlementRefusal(error: unknown): SettlementRefusal | null {
  const code = errorCode(error)

  if (!isSettlementRefusalCode(code)) return null

  return { code, message: serverWords(error) }
}
