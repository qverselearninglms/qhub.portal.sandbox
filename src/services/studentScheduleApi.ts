import apiClient from "@/lib/clients/apiClient"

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

const AUTH = { access_token: true } as const

export const studentScheduleApi = {
  /** The next fortnight. Empty for a student with no synced calendar. */
  upcomingEvents: () =>
    apiClient
      .get<{ data: WireCalendarEvent[] }>("/calendar/events/my/upcoming", AUTH)
      .then((r) => r.data ?? []),
}

export const studentScheduleQueryOptions = {
  events: () => ({
    queryKey: ["calendar", "my", "upcoming"] as const,
    queryFn: () => studentScheduleApi.upcomingEvents(),
  }),
}
