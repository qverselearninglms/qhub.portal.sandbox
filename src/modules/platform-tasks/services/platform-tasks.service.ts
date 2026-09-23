import apiClient from "@/lib/clients/apiClient"
import type {
  AssignableAdmin,
  CreateTaskPayload,
  PlatformTask,
  TaskListResponse,
  TaskScope,
  TaskStatusFilter,
  TaskTimeline,
  TeamMetric,
} from "@/modules/platform-tasks/types"

const AUTH = { access_token: true } as const

export const platformTaskKeys = {
  all: ["platform", "tasks"] as const,
  list: (scope: TaskScope, status: TaskStatusFilter) =>
    [...platformTaskKeys.all, "list", scope, status] as const,
  team: () => [...platformTaskKeys.all, "team"] as const,
  assignable: () => [...platformTaskKeys.all, "assignable"] as const,
}

export const platformTasksService = {
  list: async (params: {
    scope: TaskScope
    status: TaskStatusFilter
  }): Promise<TaskListResponse> => {
    const query = new URLSearchParams({ scope: params.scope })
    if (params.status) query.set("status", params.status)

    return apiClient.get<TaskListResponse>(
      `/platform/tasks?${query.toString()}`,
      AUTH
    )
  },

  team: async (days = 30): Promise<TeamMetric[]> =>
    (
      await apiClient.get<{ data: TeamMetric[] }>(
        `/platform/tasks/team?days=${days}`,
        AUTH
      )
    ).data,

  /**
   * The directory the New task composer assigns from: every registered
   * platform admin holding tasks.read, already sorted by username.
   *
   * The whole directory, in one response, filtered in the composer — there is
   * no query parameter and no cap. The six-hit cap belongs to the institution
   * picker, which searches hundreds of tenants; this list is the staff of one
   * console. An empty array is a real answer, not an error.
   */
  assignable: async (): Promise<AssignableAdmin[]> =>
    (
      await apiClient.get<{ data: AssignableAdmin[] }>(
        "/platform/tasks/assignable",
        AUTH
      )
    ).data,

  /**
   * Raise a task (bundle 70). Gated on tasks.manage, which is also what shows
   * the button that opens the composer.
   */
  create: async (payload: CreateTaskPayload): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }, CreateTaskPayload>(
        "/platform/tasks",
        payload,
        AUTH
      )
    ).data,

  accept: async (id: number, timeline?: TaskTimeline): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }>(
        `/platform/tasks/${id}/accept`,
        timeline ? { timeline } : {},
        AUTH
      )
    ).data,

  /**
   * Cancel rather than resolve.
   *
   * The reason is optional, as it is on the API: the console cancels through
   * the shared confirm, which explains what cancelling does and collects no
   * text. An empty one is not sent at all — a stored blank would read later
   * as a reason that was given and says nothing.
   */
  cancel: async (id: number, reason?: string): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }, { reason?: string }>(
        `/platform/tasks/${id}/cancel`,
        reason?.trim() ? { reason: reason.trim() } : {},
        AUTH
      )
    ).data,

  resolve: async (id: number): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }>(
        `/platform/tasks/${id}/resolve`,
        {},
        AUTH
      )
    ).data,

  addStep: async (id: number, body: string): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }>(
        `/platform/tasks/${id}/steps`,
        { body },
        AUTH
      )
    ).data,

  completeStep: async (stepId: number): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }>(
        `/platform/task-steps/${stepId}/complete`,
        {},
        AUTH
      )
    ).data,

  tag: async (
    id: number,
    platformUserId: number,
    note?: string
  ): Promise<PlatformTask> =>
    (
      await apiClient.post<{ data: PlatformTask }>(
        `/platform/tasks/${id}/tag`,
        { platformUserId, ...(note ? { note } : {}) },
        AUTH
      )
    ).data,
}
