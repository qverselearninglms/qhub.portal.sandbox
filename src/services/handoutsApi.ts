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

  /**
   * THE STUDENT'S OWN UNFINISHED ATTEMPT, or null — B214 §2.
   *
   * This is what turns one Buy button into the three states Design redrew. It
   * is never another student's: the server keys it by the signed-in user, and
   * a shelf that reported somebody else's would hold this student's Buy button
   * shut over a payment they never started.
   */
  attempt: WireHandoutAttempt | null
}

export type WireHandoutAttempt = {
  /** The payment reference. In the drawn copy, and the handle support has. */
  ref: string
  /**
   * `INITIATED` — the money is in flight and the server has not yet asked the
   * gateway — or `FAILED`, which came back refused. Those are the only two the
   * server reports: a settled attempt is `bought`, and an expired one is no
   * attempt at all, the row returning to a plain Buy button.
   */
  state: "INITIATED" | "FAILED"
  /** ISO-8601, when they pressed Buy. */
  openedAt: string | null
  /**
   * ISO-8601, when they may press Buy again — the attempt's start plus the
   * SWEEP'S grace, computed by the server.
   *
   * NOT DERIVED HERE, and that is deliberate. The portal would have to be told
   * the grace to compute it, and a second copy of that number is exactly the
   * drift B214 §3 rules against: it would read correctly until somebody tuned
   * the sweep, and then tell a student to come back at a time the server had
   * stopped honouring. Null on a FAILED attempt — nothing is pending.
   */
  retryFrom: string | null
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

  /**
   * Open a checkout and get the gateway link to send the student to.
   *
   * `callbackUrl` IS WHERE THEY COME BACK TO, and it is the page they left —
   * so a student who pays lands back on their own course with the row already
   * showing "confirming payment". Sending them to a generic receipt page would
   * lose the course they were reading.
   *
   * THE SERVER MAY REFUSE THIS, with 422 and a sentence meant for the student:
   * not registered on the course, already bought it, or — B214 §3 — a payment
   * already open on this handout. The sentence is shown as-is rather than
   * reworded, because the open-attempt one carries the reference.
   */
  openCheckout: (handoutId: number, callbackUrl: string) =>
    apiClient
      .post<{
        data: { ref: string; authorizationUrl: string; priceMinor: number }
      }>(`/handouts/${handoutId}/purchase`, { callback_url: callbackUrl }, AUTH)
      .then((r) => r.data),

  /**
   * "Check now" — ask the gateway about ONE attempt, in the request.
   *
   * RATE-LIMITED SERVER-SIDE to one press every 30 seconds per attempt (B214
   * §2), which answers 429. The caller shows "Checked just now" rather than an
   * error for that status: the student did nothing wrong, and the sweep is
   * asking anyway.
   */
  check: (ref: string) =>
    apiClient
      .post<{
        data: { ref: string; state: string; settled: boolean }
      }>(`/handouts/purchases/${ref}/settle`, {}, AUTH)
      .then((r) => r.data),

  /**
   * What the reader needs to open — B213 Part 2 / B214 §1.
   *
   * ADDRESSED BY THE SALE'S REFERENCE and not by a handout id, which is the
   * server's own choice: `ref` is unique and opaque and names the buyer and
   * the handout in one value, so the reader's URL carries no ids.
   *
   * `ready` IS NOT A LOADING FLAG. It is whether the server has rendered the
   * pages at all; a bought handout whose PDF was replaced can be not-ready
   * long after the sale. The reader draws its own state for that, separate
   * from a page that failed to fetch.
   */
  reader: (saleRef: string) =>
    apiClient
      .get<{
        data: {
          ref: string
          handoutId: number
          title: string
          lecturer: string
          pages: number | null
          ready: boolean
          linkMinutes: number
        }
      }>(`/handouts/sales/${saleRef}`, AUTH)
      .then((r) => r.data),

  /**
   * A signed link to ONE page.
   *
   * MINTED PER PAGE, not per handout, and that is the point of the design: the
   * link is short-lived (`linkMinutes`) and names a single page, so a bought
   * handout never becomes a shareable folder of images. It is why the reader
   * has a real "Loading page n…" state.
   *
   * TWO REFUSALS THE SERVER KEEPS APART: 409 when the handout's pages are not
   * written yet, 404 when that page is not in this handout. The caller must
   * not retry either — neither improves by asking again, which is why the
   * reader's query sets `retry: false` and offers a button instead.
   */
  pageLink: (saleRef: string, page: number) =>
    apiClient
      .get<{
        data: { url: string; page: number; linkMinutes: number }
      }>(`/handouts/sales/${saleRef}/pages/${page}/link`, AUTH)
      .then((r) => r.data),

  /**
   * The receipt for one sale — B214 §9.
   *
   * ONE READ for the whole document, even though the shelf row already
   * carries the amount, the title and the lecturer. A receipt is forwarded and
   * quoted at support, so every field on it comes from one answer about one
   * sale rather than from three places that could disagree.
   *
   * NO `paidBy` AND NO METHOD. Nothing in the estate captures how a student
   * paid, so the server sends no such row — see its `receipt()` for why a
   * defaulted "Card" would be worse than its absence.
   */
  receipt: (saleRef: string) =>
    apiClient
      .get<{
        data: {
          ref: string
          paidAt: string | null
          handout: string
          courseCode: string
          lecturer: string
          student: string
          matric: string
          amountMinor: number
          paidTo: string
          email: string
        }
      }>(`/handouts/sales/${saleRef}/receipt`, AUTH)
      .then((r) => r.data),
}

export const handoutQueryOptions = {
  forCourse: (courseId: number) => ({
    queryKey: ["handouts", "course", courseId] as const,
    queryFn: () => handoutsApi.forCourse(courseId),
  }),
}
