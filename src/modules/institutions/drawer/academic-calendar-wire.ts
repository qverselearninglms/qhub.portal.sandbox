/**
 * The academic calendar as `GET /platform/tenants/{tenant}/academic-calendar`
 * serves it.
 *
 * Its own file because three surfaces read it — the tab, the session editor
 * and their suites — and the editor cannot import the tab that renders it.
 */

export type WireSemester = {
  id: number
  academicSessionId: number
  name: string
  startDate: string | null
  endDate: string | null
  isActive: boolean
}

export type WireSession = {
  id: number
  name: string
  startDate: string | null
  endDate: string | null
  isActive: boolean
  /** What a person decided: DRAFT · PENDING · REJECTED · APPROVED. */
  state: string
  /** What the dates make of it: + SCHEDULED · ACTIVE · CLOSED (B135 §1). */
  status: string
  rejectionReason: string | null
  drivesBilling: boolean
  /**
   * The registry member who proposed these dates, or null.
   *
   * Null on every path but one, which is the column's own meaning: a proposer
   * is stamped only where a school proposes and Qverse approves. A session
   * Qverse set itself was never proposed by anybody.
   */
  proposedBy?: string | null
  /*
   * The read has carried `with('semesters')` since the PUT beside it shipped,
   * and the controller says why in as many words: "the console cannot address
   * a semester it has not been told the id of … until this line the only way
   * to learn that id was a database client — a route nobody could call."
   *
   * `?? []` on every use, as every card in this drawer does: a payload thinner
   * than its type promised must not take the tab down.
   */
  semesters?: WireSemester[]
}

export type WireCalendar = {
  owner: string
  ownerSetBy: string | null
  ownerSetAt: string | null
  sessions: WireSession[]
}

/** The path every calendar verb hangs off, so one string names the resource. */
export const calendarPath = (tenantId: number) =>
  `/platform/tenants/${tenantId}/academic-calendar`

export const calendarKey = (tenantId: number) =>
  ["institutions", tenantId, "academic-calendar"] as const
