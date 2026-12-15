import apiClient from "@/lib/clients/apiClient"

/**
 * The handouts a student may see on one course page — B213 Part 4 item 1.
 *
 * WHAT THE SERVER DECIDES AND THIS DOES NOT. Which rows come back is the
 * server's call and deliberately not reproducible here: ON SALE for a student
 * registered on the course, plus anything that student already owns whatever
 * its status. A client that filtered as well would drift from
 * `HandoutEntitlement::enrolmentFor()` — the same predicate the checkout asks
 * before it opens — and the drift presents as a Buy button the checkout then
 * refuses with "You are not registered on this course."
 *
 * So this sends a course id and renders what it is given.
 */

export type WireCourseHandout = {
  id: number
  title: string
  /**
   * NULLABLE and genuinely so. A handout has no page count until the server
   * has rendered its pages, and 0 would read as an empty document. The drawn
   * row interpolates it, so the caller decides what an uncounted handout says.
   */
  pages: number | null
  /** Minor units — kobo. Never a formatted string; B212 §7b keeps one formatter. */
  priceMinor: number
  lecturer: string
  bought: boolean
  /** Present only when `bought`; the reader is addressed by it. */
  saleRef: string | null
  /** ISO-8601, present only when `bought`. */
  boughtAt: string | null
}

const AUTH = { access_token: true } as const

export const handoutsApi = {
  /**
   * `/handouts/courses/{course}` and NOT `/courses/{course}/handouts`, which is
   * the REST-looking shape and the wrong one: that prefix carries `lms.paid`
   * server-side, so the tidier URL would put the access fee in front of
   * handouts. The server's own route block records the decision.
   */
  forCourse: (courseId: number) =>
    apiClient
      .get<{
        data: { handouts: WireCourseHandout[] }
      }>(`/handouts/courses/${courseId}`, AUTH)
      .then((r) => r.data.handouts),
}

export const handoutQueryOptions = {
  forCourse: (courseId: number) => ({
    queryKey: ["handouts", "course", courseId] as const,
    queryFn: () => handoutsApi.forCourse(courseId),
  }),
}
