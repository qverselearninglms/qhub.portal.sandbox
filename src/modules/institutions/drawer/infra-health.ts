import { healthLabel } from "@/modules/platform-observability/health"
import type { HealthStatus } from "@/modules/platform-observability/types"

/**
 * The Database card's Connection value — `ifConn`, canvas:3195 and :7878.
 *
 * The drawn value is a HEALTH WORD plus a recency clause:
 *
 *     "Healthy · last successful read 38s ago"
 *
 * It shipped as "Reachable" / "Unreachable" / "Checking…", none of which the
 * canvas draws for this row and none of which is in B144 §B6's four-word
 * health vocabulary — the same ruling the health badges elsewhere in the
 * console already follow.
 *
 * Pure and separate from the card for the reason every other `*-drawn` module
 * in this drawer is: a sentence assembled in JSX can only be tested by
 * rendering.
 */

/**
 * The health word for this row, from B144 §B6's four.
 *
 * THE WORDS ARE NOT SPELLED HERE. `platform-observability/health.ts` holds
 * them and `health.test.ts` holds the whole console to it — "`health.ts`
 * holds the words and nothing that draws them holds a copy", because
 * re-inlining one is unobservable: the row renders identically and the drift
 * §B6 withdrew is reopened the moment one of the two copies is edited. This
 * module maps a reachability probe onto a status and lets `healthLabel` say
 * the word.
 *
 * ONLY THREE OF THE FOUR ARE REACHABLE from here, deliberately: `WARN` /
 * "Attention" has no condition on a binary probe — there is no state in
 * which a `SELECT 1` comes back half-well — and inventing one would be a
 * product judgement this surface has no business making.
 */
export function connectionStatus(read: {
  loading: boolean
  reachable: boolean | undefined
}): HealthStatus | null {
  if (read.loading || read.reachable === undefined) return null

  return read.reachable ? "OK" : "FAIL"
}

export function connectionWord(read: {
  loading: boolean
  reachable: boolean | undefined
}): string {
  return healthLabel(connectionStatus(read))
}

/**
 * How long ago the last successful read was, in the drawn clause's own shape.
 *
 * SECONDS BELOW A MINUTE, which is what the drawn "38s ago" is, then minutes,
 * then hours. The API answers `reachableAt` as the instant it performed the
 * probe, so on a healthy school this is a handful of seconds and the clause
 * reads as the canvas drew it.
 *
 * Never negative: clock skew between the API's host and the reader's browser
 * is enough to put the stamp in the future, and "last successful read -3s
 * ago" reads as a fault.
 */
export function lastReadClause(
  reachableAt: string | null | undefined,
  now: Date = new Date()
): string {
  if (reachableAt === null || reachableAt === undefined) return ""

  const seconds = Math.max(
    0,
    Math.floor((now.getTime() - new Date(reachableAt).getTime()) / 1000)
  )

  if (seconds < 60) return `last successful read ${seconds}s ago`

  const minutes = Math.floor(seconds / 60)

  if (minutes < 60) return `last successful read ${minutes}m ago`

  return `last successful read ${Math.floor(minutes / 60)}h ago`
}

/**
 * The whole drawn value.
 *
 * The clause is dropped WITH its separator when there is nothing to say —
 * a failing database has no successful read to date, and "Failing · " with
 * nothing after it reads as a value that failed to load rather than one that
 * does not exist. Same rule as the DEPLOYMENT card's owner sub-line.
 */
export function connectionValue(
  read: {
    loading: boolean
    reachable: boolean | undefined
    reachableAt: string | null | undefined
  },
  now: Date = new Date()
): string {
  const clause = lastReadClause(read.reachableAt, now)
  const word = connectionWord(read)

  return clause === "" ? word : `${word} · ${clause}`
}

/** The tone the drawn row carries: accent on a healthy read, negative else. */
export function connectionTone(read: {
  loading: boolean
  reachable: boolean | undefined
}): string {
  /*
   * KEYED ON THE STATUS, NOT ON THE WORD. Comparing the rendered label would
   * put a copy of "Healthy" in this file, which is exactly what
   * `health.test.ts` forbids and why.
   */
  const status = connectionStatus(read)

  if (status === null) return "var(--txt4)"

  return status === "OK" ? "var(--accent)" : "var(--neg)"
}
