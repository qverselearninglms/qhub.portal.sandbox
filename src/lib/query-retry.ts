import { errorStatus } from "@/lib/api-error"

/** react-query's own default, kept for everything that is not an auth refusal. */
export const DEFAULT_QUERY_RETRIES = 3

/**
 * WHETHER TO TRY A FAILED QUERY AGAIN.
 *
 * Never for a 401 or 403. By the time either reaches react-query, apiClient's
 * interceptor has already made its one refresh attempt — guarded by `_retry` —
 * and thrown. Asking again cannot change the answer; it only re-runs the same
 * refused refresh.
 *
 * This mattered because `retry` sat commented out in Providers, so queries took
 * the default of 3. On a polling query that is four requests and four refused
 * refreshes per tick: the bell reads notifications every MESSAGES_POLL_MS from
 * every screen, so one lapsed session produced a steady stream of 401s for as
 * long as the tab stayed open.
 *
 * Everything else keeps the default count — this narrows the predicate rather
 * than switching retries off, so a flaky network still gets its three.
 */
export function retryUnlessAuthRejected(
  failureCount: number,
  error: unknown
): boolean {
  const status = errorStatus(error)

  if (status === 401 || status === 403) return false

  return failureCount < DEFAULT_QUERY_RETRIES
}
