import apiClient from "@/lib/clients/apiClient"
import type {
  CourseOption,
  MediaItem,
  MediaList,
  TutorOption,
} from "@/modules/platform-media/types"
import type { AxiosRequestConfig } from "axios"

const AUTH = { access_token: true } as const

/**
 * The biggest request the estate will carry today — 32 MB.
 *
 * This is the web server's and PHP's ceiling, not the encoder's: Laravel's own
 * rule already allows 2 GB (`'file' => ['required', 'file', 'max:2097152']`),
 * but a body over 32 MB is refused with a 413 before PHP is reached, so the
 * dialog says 32 MB (MI:1826) and checks it before spending anybody's
 * bandwidth. It rises to 2 GB when chunked upload ships (D16a).
 */
export const UPLOAD_CEILING_BYTES = 32 * 1024 * 1024

/**
 * The same ceiling as the dialogs print it — "32 MB".
 *
 * Derived rather than typed a second time. The figure was written out in the
 * over-limit card's body and again in the file picker's hint, and the portal's
 * upload would have made a fourth place for the ceiling to drift in. There is
 * one number now and every sentence reads it.
 */
export const UPLOAD_CEILING_LABEL = `${UPLOAD_CEILING_BYTES / 1024 / 1024} MB`

/**
 * The same refusal, arriving from the server instead of caught here.
 *
 * Read structurally rather than by `instanceof`: the upload can reject with
 * the client's own normalized error (`status`) or, if anything ever sends the
 * raw axios failure on, with the axios shape (`response.status`). Both are the
 * one fact worth acting on — the body was too big and nothing was stored.
 */
export function isRequestTooLarge(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false

  const e = error as { status?: unknown; response?: { status?: unknown } }

  return e.status === 413 || e.response?.status === 413
}

/**
 * How much of the request body has actually gone out, as a whole percent.
 *
 * Real progress, not a timer (MI:1862) — so it is derived from the bytes the
 * browser reports rather than from elapsed time. `total` is absent on the rare
 * transport that cannot measure the body; 0 is the honest answer there, since
 * the alternative is a bar that moves without knowing anything. Floored, so
 * the line never reads 100% while bytes are still in flight.
 */
export function uploadPercent(
  loaded: number,
  total: number | undefined
): number {
  if (total === undefined || total <= 0) return 0

  return Math.max(0, Math.min(100, Math.floor((loaded / total) * 100)))
}

/**
 * The upload's own request config: axios's, plus the flag the client's request
 * interceptor reads to attach the bearer. The interceptor's config type is
 * internal to apiClient, so the one field it needs is declared here rather
 * than widening that module.
 */
type UploadRequestConfig = AxiosRequestConfig<FormData> & {
  _accessToken?: boolean
}

export const mediaService = {
  /**
   * One page of the library.
   *
   * `page` is the server's own pager (Laravel reads it off the query string);
   * without it every request is page one and nothing past the first
   * `perPage` items can be reached.
   */
  list: (
    params: {
      institution?: number | ""
      kind?: string
      search?: string
      perPage?: number
      page?: number
    } = {}
  ) => apiClient.get<MediaList>("/platform/media", { ...AUTH, params }),

  /**
   * Upload a lecture, reporting how far the body has actually got.
   *
   * FormData rather than JSON because the file goes with it; apiClient strips
   * its own Content-Type for FormData so the multipart boundary survives.
   *
   * `institutionId` is sent as "*" for every institution — an explicit choice
   * rather than an omitted field, so the server can tell the two apart.
   *
   * It goes through the shared axios instance rather than `apiClient.post`
   * because `RequestOptions` carries no `onUploadProgress`, and a progress
   * bar driven by anything other than the transport is a timer wearing a
   * bar's clothes. The instance is the same one `post` uses, so the bearer,
   * the FormData Content-Type strip, the 401 refresh and the error
   * normalisation all still apply.
   */
  upload: async (payload: {
    title: string
    institutionId: number | "*"
    levels: string[]
    courseId?: number | null
    tutorId?: number | null
    file: File
    /** Whole percent of the body sent so far, on every transport event. */
    onProgress?: (percent: number) => void
  }): Promise<MediaItem> => {
    const body = new FormData()

    body.append("title", payload.title)
    body.append("institutionId", String(payload.institutionId))
    payload.levels.forEach((l) => body.append("levels[]", l))

    if (payload.courseId != null)
      body.append("courseId", String(payload.courseId))
    if (payload.tutorId != null) body.append("tutorId", String(payload.tutorId))

    body.append("file", payload.file)

    const response = await apiClient
      .getAxiosInstance()
      .request<{ data: MediaItem }>({
        url: "/platform/media",
        method: "POST",
        data: body,
        // The singleton's 10-second default is a whole-request timeout: a
        // 32 MB lecture on a Lagos connection is still climbing at ten
        // seconds, and axios would abort an upload that is going fine. The
        // dialog's 30-second no-movement watch guards this instead, because
        // it measures the thing that actually goes wrong.
        timeout: 0,
        onUploadProgress: (event) =>
          payload.onProgress?.(uploadPercent(event.loaded, event.total)),
        _accessToken: AUTH.access_token,
      } as UploadRequestConfig)

    return response.data.data
  },

  /** One school's catalogue. Read live — a mirror would offer dead courses. */
  courses: async (tenantId: number, search: string): Promise<CourseOption[]> =>
    (
      await apiClient.get<{ data: CourseOption[] }>(
        `/platform/media/institutions/${tenantId}/courses`,
        { ...AUTH, params: { search } }
      )
    ).data,

  tutors: async (tenantId: number, search: string): Promise<TutorOption[]> =>
    (
      await apiClient.get<{ data: TutorOption[] }>(
        `/platform/media/institutions/${tenantId}/tutors`,
        { ...AUTH, params: { search } }
      )
    ).data,
}
