/**
 * The timelines an assignee can commit to when accepting.
 *
 * Picking one is what unlocks Accept — unless the task carried a resolve-by
 * at creation (engineering tickets), where the deadline is not the assignee's
 * to choose and Accept is one click.
 */
export const TASK_TIMELINES = ["4h", "8h", "1d", "2d", "3d"] as const
export type TaskTimeline = (typeof TASK_TIMELINES)[number]

export type TaskStep = {
  id: number
  body: string
  done: boolean
  completedBy: string | null
  completedAt: string | null
}

export type TaskTag = {
  user: string | null
  note: string | null
}

export type PlatformTask = {
  id: number
  reference: string
  title: string
  body: string | null
  priority: string
  /** Derived from timestamps server-side. There is no status picker. */
  status: string
  source: string | null
  institution: string | null
  ticketId: number | null
  assignee: string | null
  assigneeId: number | null
  assigner: string | null
  awaitingAcceptance: boolean
  overdue: boolean
  deadlineSetAtCreation: boolean
  assignedAt: string | null
  acceptedAt: string | null
  resolveBy: string | null
  resolvedAt: string | null
  minutesToAccept: number | null
  minutesToResolve: number | null
  steps: TaskStep[]
  tags: TaskTag[]
}

export type TaskListResponse = {
  data: PlatformTask[]
  meta: {
    openForYou: number
    awaitingAcceptance: number
  }
}

export type TeamMetric = {
  id: number
  staff: string
  open: number
  awaitingAcceptance: number
  /** Null, not zero, where nothing has completed — "no data" is not "instant". */
  avgAcceptMinutes: number | null
  avgResolveMinutes: number | null
}

export type TaskScope = "mine" | "all"
export type TaskStatusFilter = "" | "open" | "awaiting" | "resolved"

/**
 * The priorities the New task composer offers, in the drawn order
 * (MI:6098 `const pris = ["URGENT", "HIGH", "NORMAL"]`).
 *
 * The API accepts LOW as well (PlatformTask::PRIORITIES), and a task can
 * still arrive at LOW from the ticket path; it is simply never *created* at
 * LOW from here, per B67-13. So this is the composer's set, not the model's.
 */
export const TASK_PRIORITIES = ["URGENT", "HIGH", "NORMAL"] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

/**
 * One row of GET /platform/tasks/assignable — a registered platform admin
 * holding tasks.read, which is who a task may be handed to (bundle 70 answer
 * 5).
 *
 * `name` is the display form the console writes staff in ("A. Rivera"), or
 * the raw username where the account carries no first or last name; never
 * empty, so the initials circle always has something to slice. `role` is
 * every role the account holds, joined with ", ", and is shown raw — role
 * names are lower-case identifiers across this console and are not
 * title-cased here. There is no email field: the ruling removes the email
 * path, because tasks are internal.
 */
export type AssignableAdmin = {
  id: number
  name: string
  role: string
}

/**
 * What the composer posts to POST /platform/tasks.
 *
 * No `steps` key. The endpoint validates one, but bundle 70 answer 4 rules
 * steps out of the dialog — steps stay the assignee's, and the API's array is
 * for programmatic creation. Leaving the key off is what makes that true of
 * the wire and not only of the markup.
 */
export type CreateTaskPayload = {
  title: string
  body?: string
  priority: TaskPriority
  assignedTo?: number
  tenantId?: number
  /** An ISO instant, read off the WAT wall clock the picker shows. */
  resolveBy?: string
}
