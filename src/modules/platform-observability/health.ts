import type { HealthStatus } from "@/modules/platform-observability/types"

/**
 * THE FOUR WORDS THE CONSOLE USES FOR HEALTH — B144 §B6.
 *
 *   "four health states: Healthy · Attention · Failing · Unknown ✓ existing.
 *    Withdrawn: the canvas's HEALTHY/DEGRADED pair."
 *
 * ===================================================================
 * ✓ existing WAS HALF TRUE, WHICH IS WHY THIS FILE EXISTS
 * ===================================================================
 * `HealthBadge` did ship exactly these four, in a private `STYLES` record.
 * The Operations page shipped a second set from a function of its own —
 * `HEALTHY` · `WARNING` · `DEGRADED`, upper-cased, with no fourth state at
 * all, so an unscored institution read as healthy. Two vocabularies for one
 * measurement is what §B6 withdraws, and a ruling that names one of them
 * ("the canvas's HEALTHY/DEGRADED pair") is naming that function.
 *
 * So the words move out of the badge and into one place both read.
 *
 * ===================================================================
 * UNKNOWN IS NOT A STATUS, IT IS THE ABSENCE OF ONE
 * ===================================================================
 * `HealthStatus` is `"OK" | "WARN" | "FAIL"`. The fourth word is what a value
 * outside that union earns — a status the collector has never written, or one
 * a newer API has added that this client does not know. `HealthBadge` already
 * treated it that way, falling through its record to "Unknown"; this keeps
 * that behaviour and makes it the contract rather than a lookup miss.
 */
export const HEALTH_LABELS: Record<HealthStatus, string> = {
  OK: "Healthy",
  WARN: "Attention",
  FAIL: "Failing",
}

/** What §B6 calls a status this client has no word for. */
export const HEALTH_UNKNOWN = "Unknown"

export function healthLabel(status: HealthStatus | null | undefined): string {
  return (
    (status === null || status === undefined
      ? undefined
      : HEALTH_LABELS[status]) ?? HEALTH_UNKNOWN
  )
}
