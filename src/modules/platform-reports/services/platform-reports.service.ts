import apiClient from "@/lib/clients/apiClient"
import type {
  GenerateReportPayload,
  ReportFormat,
  ReportRun,
  ReportRunDetail,
  ReportRunPage,
  ReportSchedule,
  ReportTemplate,
} from "@/modules/platform-reports/types"

const AUTH = { access_token: true } as const

/**
 * The two routes the builder can post to.
 *
 * Named here rather than written twice, because which of them a submission
 * goes to is the whole difference between Once and Weekly/Monthly: the
 * builder decides the route and this file makes the call, and a string typed
 * out in both places is a route that can drift in one of them.
 */
export const REPORT_RUNS_PATH = "/platform/reports"
export const REPORT_SCHEDULES_PATH = "/platform/reports/schedules"

/**
 * What POST /platform/reports is asked for.
 *
 * The generate payload plus the builder's optional recipients — who this
 * one-off is addressed to. A schedule keeps its own list; a run asked for
 * once had nowhere to put one until the backend grew this field.
 */
export type CreateReportPayload = GenerateReportPayload & {
  recipients?: string[]
}

/**
 * What POST /platform/reports/schedules is asked for.
 *
 * No period: a schedule's window is the frequency it runs at, and the
 * backend derives it per run. `title` is required here and optional on a run
 * — a schedule's rows are the only place its name is ever written.
 */
export type ScheduleReportPayload = {
  template: string
  title: string
  sections?: string[]
  frequency: "WEEKLY" | "MONTHLY"
  format?: ReportFormat
  recipients?: string[]
  /** Empty is every institution, as it is on a run. */
  tenantIds?: number[]
}

/**
 * How many runs the history lists at a time.
 *
 * Eight, the smallest of the console's page sizes (8 / 16 / 32). Named and
 * sent rather than left to the endpoint's own default of 25: the server
 * decides nothing about how this table looks.
 */
export const REPORT_RUNS_PAGE_SIZE = 8

export const platformReportKeys = {
  all: ["platform", "reports"] as const,
  templates: () => [...platformReportKeys.all, "templates"] as const,
  // The size is part of the key: two sizes of the same page are two different
  // answers, and a key that leaves it out serves the first one for both.
  runs: (status: string, page: number, perPage: number) =>
    [...platformReportKeys.all, "runs", status, page, perPage] as const,
  schedules: () => [...platformReportKeys.all, "schedules"] as const,
}

export const platformReportsService = {
  templates: async (): Promise<{
    templates: ReportTemplate[]
    formats: ReportFormat[]
  }> => {
    const res = await apiClient.get<{
      data: ReportTemplate[]
      meta: { formats: ReportFormat[] }
    }>("/platform/reports/templates", AUTH)

    return { templates: res.data, formats: res.meta.formats }
  },

  runs: async (params: {
    status?: string
    page?: number
    perPage?: number
  }): Promise<ReportRunPage> => {
    const query = new URLSearchParams()
    if (params.status) query.set("status", params.status)
    if (params.page) query.set("page", String(params.page))
    query.set("perPage", String(params.perPage ?? REPORT_RUNS_PAGE_SIZE))

    return apiClient.get<ReportRunPage>(
      `/platform/reports?${query.toString()}`,
      AUTH
    )
  },

  generate: async (payload: CreateReportPayload): Promise<ReportRun> =>
    (
      await apiClient.post<{ data: ReportRun }, CreateReportPayload>(
        REPORT_RUNS_PATH,
        payload,
        AUTH
      )
    ).data,

  /**
   * One run, with its contents.
   *
   * Separate from the list because building a report's tables is real work,
   * and the list would become expensive for data nobody has asked to see.
   */
  show: async (id: number): Promise<ReportRunDetail> =>
    (
      await apiClient.get<{ data: ReportRunDetail }>(
        `/platform/reports/${id}`,
        {
          access_token: true,
        }
      )
    ).data,

  rerun: async (id: number): Promise<ReportRun> =>
    (
      await apiClient.post<{ data: ReportRun }>(
        `/platform/reports/${id}/rerun`,
        {},
        AUTH
      )
    ).data,

  destroy: async (id: number): Promise<void> => {
    await apiClient.delete(`/platform/reports/${id}`, AUTH)
  },

  schedules: async (): Promise<ReportSchedule[]> =>
    (
      await apiClient.get<{ data: ReportSchedule[] }>(
        REPORT_SCHEDULES_PATH,
        AUTH
      )
    ).data,

  /**
   * Ask for a recurring report.
   *
   * The response is the new schedule's id and nothing else, so the card is
   * refreshed from the list rather than from what came back — the scheduler
   * sets the first next-run time, and only the list has it.
   */
  createSchedule: async (
    payload: ScheduleReportPayload
  ): Promise<{ id: number }> =>
    (
      await apiClient.post<{ data: { id: number } }, ScheduleReportPayload>(
        REPORT_SCHEDULES_PATH,
        payload,
        AUTH
      )
    ).data,

  updateSchedule: async (
    id: number,
    payload: { isActive?: boolean }
  ): Promise<void> => {
    await apiClient.patch(`/platform/reports/schedules/${id}`, payload, AUTH)
  },

  destroySchedule: async (id: number): Promise<void> => {
    await apiClient.delete(`/platform/reports/schedules/${id}`, AUTH)
  },

  /**
   * Fetch the artefact as a blob and hand it to the browser.
   *
   * Not a plain <a href>: the API needs the bearer token, and a link carries
   * no headers — it would 401 and the operator would see a broken download
   * with no explanation. Fetching it here also means the download is
   * attributable, which matters because opening a report is an audited event.
   */
  download: async (run: {
    id: number
    reference: string
    format: string
  }): Promise<void> => {
    const blob = await apiClient.get<Blob>(
      `/platform/reports/${run.id}/download`,
      { ...AUTH, responseType: "blob" }
    )

    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${run.reference}.${run.format.toLowerCase()}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}
