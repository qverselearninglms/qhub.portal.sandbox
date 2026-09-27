"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"

import {
  platformReportKeys,
  platformReportsService,
  REPORT_RUNS_PAGE_SIZE,
  type CreateReportPayload,
  type ScheduleReportPayload,
} from "@/modules/platform-reports/services/platform-reports.service"
import type { ReportRun } from "@/modules/platform-reports/types"

/** How long the list waits before asking again while anything is unsettled. */
export const RUNS_POLL_MS = 3000

/**
 * The statuses a run is still moving through.
 *
 * QUEUED belongs here as much as RUNNING. A run the backend has accepted but
 * not started is exactly the row waiting for an answer, and polling only on
 * RUNNING stopped the list before it could ever see the change: the row sat at
 * SCHEDULED until somebody reloaded the page, which is the one thing polling
 * exists to save them.
 */
const UNSETTLED: ReadonlyArray<ReportRun["status"]> = ["QUEUED", "RUNNING"]

/**
 * How long until the list asks again, or false to stop asking.
 *
 * Stops once every run has settled, rather than polling an idle screen for
 * ever.
 */
export function runsRefetchInterval(
  runs: ReadonlyArray<Pick<ReportRun, "status">> | undefined
): number | false {
  return (runs ?? []).some((r) => UNSETTLED.includes(r.status))
    ? RUNS_POLL_MS
    : false
}

export function useReportTemplates() {
  return useQuery({
    queryKey: platformReportKeys.templates(),
    queryFn: () => platformReportsService.templates(),
    staleTime: 10 * 60 * 1000,
  })
}

export function useReportRuns(
  status: string,
  page: number,
  perPage: number = REPORT_RUNS_PAGE_SIZE
) {
  return useQuery({
    queryKey: platformReportKeys.runs(status, page, perPage),
    queryFn: () => platformReportsService.runs({ status, page, perPage }),
    placeholderData: (previous) => previous,
    /**
     * A run goes QUEUED → RUNNING → READY without the console asking again, so
     * the list polls while anything is still on its way there.
     */
    refetchInterval: (query) => runsRefetchInterval(query.state.data?.data),
  })
}

export function useReportSchedules() {
  return useQuery({
    queryKey: platformReportKeys.schedules(),
    queryFn: () => platformReportsService.schedules(),
  })
}

export function useGenerateReport() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateReportPayload) =>
      platformReportsService.generate(payload),
    onSuccess: (run) => {
      toast.success(
        `${run.reference} queued. You will be told when it is ready.`
      )
      void queryClient.invalidateQueries({ queryKey: platformReportKeys.all })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That report could not be generated.")),
  })
}

/**
 * Ask for a recurring report.
 *
 * The toast names the frequency and the report, as the draft's notification
 * does ("Report scheduled weekly: …"): a schedule produces nothing at the
 * moment it is made, so the confirmation is the only evidence it exists
 * until the card below refreshes.
 */
export function useCreateSchedule() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ScheduleReportPayload) =>
      platformReportsService.createSchedule(payload),
    onSuccess: (_data, payload) => {
      toast.success(
        `Report scheduled ${payload.frequency.toLowerCase()}: ${payload.title}`
      )
      void queryClient.invalidateQueries({ queryKey: platformReportKeys.all })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That schedule could not be created.")),
  })
}

export function useReportRun(id: number | null) {
  return useQuery({
    queryKey: [...platformReportKeys.all, "run", id],
    queryFn: () => platformReportsService.show(id as number),
    enabled: id !== null,
  })
}

export function useRerunReport() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => platformReportsService.rerun(id),
    onSuccess: (run) => {
      toast.success(
        `Re-running as ${run.reference} — the data will have moved on.`
      )
      void queryClient.invalidateQueries({ queryKey: platformReportKeys.all })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That re-run could not start.")),
  })
}

export function useDeleteReport() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => platformReportsService.destroy(id),
    onSuccess: () => {
      toast.success("Report deleted, along with its file.")
      void queryClient.invalidateQueries({ queryKey: platformReportKeys.all })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That report could not be deleted.")),
  })
}

export function useToggleSchedule() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { id: number; isActive: boolean }) =>
      platformReportsService.updateSchedule(input.id, {
        isActive: input.isActive,
      }),
    onSuccess: (_data, input) => {
      toast.success(input.isActive ? "Schedule resumed." : "Schedule paused.")
      void queryClient.invalidateQueries({
        queryKey: platformReportKeys.schedules(),
      })
    },
    onError: (e) =>
      toast.error(envelopeMessage(e, "That schedule could not change.")),
  })
}
