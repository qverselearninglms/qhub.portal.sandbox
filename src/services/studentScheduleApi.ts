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

export type WireAssessment = {
  id: number
  /** Free text, not an enum. Today every row Moodle sends is "assignment". */
  assessmentType: string
  name: string
  /** Raw HTML when present; null means Moodle sent no description. */
  description: string | null
  /** Null means no deadline recorded — NOT "due now". */
  dueDate: string | null
  /** Null means not recorded. Zero is a real mark and means something else. */
  maxGrade: number | null
  isVisible: boolean
  /**
   * The course it belongs to. The server sends this and the type used to drop
   * it, so a code and a title it already knew were being thrown away before
   * they reached the row.
   */
  course: { code: string; title: string; semesterName: string | null } | null
}

const AUTH = { access_token: true } as const

export const studentScheduleApi = {
  /** The next fortnight. Empty for a student with no synced calendar. */
  upcomingEvents: () =>
    apiClient
      .get<{ data: WireCalendarEvent[] }>("/calendar/events/my/upcoming", AUTH)
      .then((r) => r.data ?? []),

  /**
   * Not paginated, unlike /assessments/my — the server returns the next ten.
   *
   * The kind is asked for rather than filtered out afterwards. The limit is
   * applied by the database, so narrowing this side would narrow the top ten
   * of EVERY kind: ten assignments falling before the first quiz would hide
   * every quiz the student has, and the screen would say nothing is due while
   * something was.
   */
  upcomingAssessments: (types?: string[]) =>
    apiClient
      .get<{
        data: WireAssessment[]
      }>(
        types === undefined || types.length === 0
          ? "/assessments/upcoming"
          : `/assessments/upcoming?type=${encodeURIComponent(types.join(","))}`,
        AUTH
      )
      .then((r) => r.data ?? []),
}

export const studentScheduleQueryOptions = {
  events: () => ({
    queryKey: ["calendar", "my", "upcoming"] as const,
    queryFn: () => studentScheduleApi.upcomingEvents(),
  }),
  assessments: (types?: string[]) => ({
    queryKey: [
      "assessments",
      "upcoming",
      (types ?? ["all"]).join(","),
    ] as const,
    queryFn: () => studentScheduleApi.upcomingAssessments(types),
  }),
}
