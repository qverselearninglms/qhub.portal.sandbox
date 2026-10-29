"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  platformTaskKeys,
  platformTasksService,
} from "@/modules/platform-tasks/services/platform-tasks.service"
import type {
  CreateTaskPayload,
  PlatformTask,
  TaskScope,
  TaskStatusFilter,
  TaskTimeline,
} from "@/modules/platform-tasks/types"

export function useTasks(scope: TaskScope, status: TaskStatusFilter) {
  return useQuery({
    queryKey: platformTaskKeys.list(scope, status),
    queryFn: () => platformTasksService.list({ scope, status }),
    placeholderData: (previous) => previous,
  })
}

export function useTeamMetrics() {
  return useQuery({
    queryKey: platformTaskKeys.team(),
    queryFn: () => platformTasksService.team(30),
  })
}

/**
 * The admins a task may be handed to, for the New task composer's dropdown.
 *
 * Fetched once and filtered in the composer: the endpoint returns the whole
 * directory sorted by username and takes no query parameter, so a keystroke
 * is not a request.
 */
export function useAssignableAdmins() {
  return useQuery({
    queryKey: platformTaskKeys.assignable(),
    queryFn: () => platformTasksService.assignable(),
  })
}

/** Everything that changes a task invalidates the same tree. */
function useTaskMutation<TVars, TData = unknown>(
  fn: (vars: TVars) => Promise<TData>,
  success: (vars: TVars, data: TData) => string
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      toast.success(success(vars, data))
      void queryClient.invalidateQueries({ queryKey: platformTaskKeys.all })
      // Accepting or ticking a step notifies somebody, so the bell should
      // reflect it without waiting for its next poll.
      void queryClient.invalidateQueries({
        queryKey: ["platform", "notifications"],
      })
    },
    onError: (e) => toast.error(writeFailure(e)),
  })
}

/**
 * Raise a task (bundle 70).
 *
 * The receipt is built by the caller and not here, because the drawn sentence
 * names things only the composer knows — the display name it offered
 * ("A. Rivera", where the created row will say "a.rivera") and the
 * institution it pinned — and one thing only the response knows, the
 * reference. So the composer passes the sentence as a function of the created
 * task, and it still reaches the reader down the module's one receipt path:
 * the toast, and the bell invalidation beside it.
 */
export function useCreateTask() {
  return useTaskMutation<
    {
      payload: CreateTaskPayload
      receipt: (task: PlatformTask) => string
    },
    PlatformTask
  >(
    ({ payload }) => platformTasksService.create(payload),
    ({ receipt }, task) => receipt(task)
  )
}

export function useAcceptTask() {
  return useTaskMutation<{ id: number; timeline?: TaskTimeline }>(
    ({ id, timeline }) => platformTasksService.accept(id, timeline),
    ({ timeline }) =>
      timeline
        ? `Accepted — due in ${timeline}. Your assigner has been told.`
        : "Accepted. Your assigner has been told."
  )
}

export function useResolveTask() {
  return useTaskMutation<number>(
    (id) => platformTasksService.resolve(id),
    () => "Marked resolved."
  )
}

export function useCancelTask() {
  return useTaskMutation<{ id: number; reason?: string }>(
    ({ id, reason }) => platformTasksService.cancel(id, reason),
    () => "Task cancelled."
  )
}

export function useAddTaskStep() {
  return useTaskMutation<{ id: number; body: string }>(
    ({ id, body }) => platformTasksService.addStep(id, body),
    () => "Step added."
  )
}

export function useCompleteTaskStep() {
  return useTaskMutation<number>(
    (stepId) => platformTasksService.completeStep(stepId),
    () => "Step ticked — the assigner has been told, with the time."
  )
}

export function useTagColleague() {
  return useTaskMutation<{ id: number; platformUserId: number; note?: string }>(
    ({ id, platformUserId, note }) =>
      platformTasksService.tag(id, platformUserId, note),
    () => "Tagged — they have been notified."
  )
}
