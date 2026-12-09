/**
 * What is scheduled for this student, and what is due.
 *
 * Both are Moodle-backed. Until an institution has a Moodle instance
 * configured, both return an empty array — which is the honest answer and not
 * a failure, and is why each surface has an empty state of its own saying so
 * in words rather than showing a blank card.
 */

export type WireCalendarEvent = {
  id: number
  /** Lowercase and NOT an enum — Moodle emits its own strings. */
  eventType: string
  name: string
  description: string | null
  startDate: string
  /** Null means a point in time, not a missing value. */
  endDate: string | null
  /** Null unless it is a live/Zoom event. */
  meetingUrl: string | null
  isVisible: boolean
  /** Null on a site-wide event that belongs to no course. */
  courseCode: string | null
  courseTitle: string | null
}

export const studentScheduleApi = {
  /**
   * The next fortnight. Always empty: there is no longer a route behind it.
   *
   * ===================================================================
   * EVERY STUDENT SAW A FAILED CARD WITH A RETRY THAT COULD NOT WORK
   * ===================================================================
   * `GET /calendar/events/my/upcoming` was removed by `3b4a9a0a refactor:
   * remove the Moodle integration`, which deleted routes/api/calendar.php.
   * That commit says it plainly: the service behind it was a read-only view
   * over `MoodleSyncCalendarEvent`, the mirror never produced a row, and ten
   * routes that had been answering `{"data":[]}` began to 404.
   *
   * Nothing re-pointed this call. So on the learn page the "This week" card
   * ran this on every load, took a 404, rendered `failed`, and offered a
   * Retry — which fired another 404. That is the repeating
   * `/api/v1/calendar/events/my/upcoming 404` in the console from the field.
   *
   * ===================================================================
   * WHY EMPTY AND NOT A DIFFERENT ROUTE
   * ===================================================================
   * Returning empty is not a workaround here, it is the contract this
   * function already documented — "Empty for a student with no synced
   * calendar" — and the sync is exactly what was withdrawn. The card has a
   * drawn empty state, so a student now sees that instead of a permanent
   * error with a button that cannot succeed.
   *
   * It is NOT re-pointed at `academic-calendar/events` or `timetable/my`.
   * Those serve different things (institution-wide dates; a weekly
   * timetable), and choosing one would be deciding what the card means —
   * a design decision, not a repair. That ask is in DESIGN_ASKS.md: withdraw
   * the card, or re-point it at the student's timetable.
   *
   * The call itself is gone rather than caught, because a caught 404 is still
   * a request, still a console error, and still retried on focus.
   */
  upcomingEvents: (): Promise<WireCalendarEvent[]> => Promise.resolve([]),
}

export const studentScheduleQueryOptions = {
  events: () => ({
    queryKey: ["calendar", "my", "upcoming"] as const,
    queryFn: () => studentScheduleApi.upcomingEvents(),
  }),
}
