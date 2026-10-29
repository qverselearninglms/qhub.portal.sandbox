/** What `POST /platform/tenants/{id}/lecturers/invitations` answers — B139 §6d. */
export type InvitedLecturer = {
  id: number
  name: string
  email: string
  staffNumber: string
  departmentId: number
  departmentName: string
  /**
   * Always true on this route, and sent anyway.
   *
   * §6d's coordinator option reads "{name} · {department} · invited, hasn't
   * signed in yet", and the client composes that from this flag rather than
   * inferring it from a null password it cannot see.
   */
  invited: boolean
}

/**
 * The invite's outcome, with `emailed` beside the account rather than folded
 * into it.
 *
 * A FAILED SEND IS NOT A FAILED INVITE — the service's own words: "the account
 * and its link exist either way, and an operator told 'failed' would invite
 * the same person twice". So this is not an error shape; it is a success with
 * one fact about the email.
 */
export type InviteOutcome = {
  lecturer: InvitedLecturer
  emailed: boolean
}

/** The six values the card collects. `title` is a KEY, never a label. */
export type AddLecturerForm = {
  title: string
  firstName: string
  lastName: string
  email: string
  staffNumber: string
  departmentId: number | null
}
