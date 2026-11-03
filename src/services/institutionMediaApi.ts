import { errorCode, errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import {
  isRequestTooLarge,
  uploadPercent,
} from "@/modules/platform-media/services/media.service"
import type { MediaLevel } from "@/modules/platform-media/types"

/**
 * The media an institution can see: its own, plus what Qverse delivered to the
 * whole estate.
 *
 * Sizes are bytes and durations seconds — raw, because "1.8 GB · 1h 42m" is a
 * rendering decision and a server that makes it has thrown the number away.
 */

export type WireMediaItem = {
  id: number
  title: string
  kind: "VIDEO" | "AUDIO" | "PDF"
  status: "PROCESSING" | "READY" | "FAILED"
  /** Already human-readable — "100L" — resolved from the stored keys. */
  levels: string[]
  courseId: number | null
  courseLabel: string | null
  tutor: string | null
  /** 0 is a real size; this column defaults to 0 rather than null. */
  bytes: number
  /** Null is genuine: nothing writes it yet, and 0 would mean zero-length. */
  durationSeconds: number | null
  /** True when Qverse delivered it to every institution, not just this one. */
  estateWide: boolean
  failedReason: string | null
  readyAt: string | null
  createdAt: string | null
}

const AUTH = { access_token: true } as const

/**
 * Refusals of `open()` that the viewer's own no-link card already draws.
 *
 * That card IS the treatment for an item with nothing behind it — it is drawn,
 * it says so in its own words, and the open control is absent beside it. A
 * notice on top of it says the same thing a second time, which reads as two
 * problems rather than one.
 *
 * Two refusals land there. 409 is "nothing behind this row yet": the row is
 * not READY, or its object has gone. 503 MEDIA_STORAGE_NOT_CONFIGURED is the
 * estate having no object storage at all — which, today, is every item; its
 * sentence is addressed to whoever provisions the bucket, not to a student.
 *
 * Told apart by the typed code and the status, never by the words. The words
 * are the server's to reword, and a refusal that quietly stops being swallowed
 * because a sentence changed is exactly the defect this replaces.
 */
export function openRefusalIsDrawn(error: unknown): boolean {
  return (
    errorCode(error) === "MEDIA_STORAGE_NOT_CONFIGURED" ||
    errorStatus(error) === 409
  )
}

/**
 * The platform's level key for a course's own numeric level.
 *
 * An institution keeps its own levels table with its own names; the media
 * vocabulary is the platform's. The numeric value is the bridge between them,
 * and this is the same ladder the server reads it by
 * (MediaItem::NUMERIC_KEYS). Null for a rung the vocabulary has no word for —
 * a level an institution invented for itself — and null for a course whose
 * level did not come back at all, because a guessed target is an upload sent
 * to the wrong cohort.
 */
const LEVEL_KEYS: Record<number, MediaLevel> = {
  100: "YEAR_1",
  200: "YEAR_2",
  300: "YEAR_3",
  400: "YEAR_4",
  500: "YEAR_5",
  600: "YEAR_6",
  700: "POSTGRADUATE",
}

export function levelKeyForNumericValue(
  numeric: number | null | undefined
): MediaLevel | null {
  if (typeof numeric !== "number") return null

  return LEVEL_KEYS[numeric] ?? null
}

/**
 * The refusal that means the body was too big — including the one that
 * arrives carrying nothing at all.
 *
 * A 413 from nginx is returned by its own error page, which does not run the
 * application's CORS middleware. The browser refuses to hand that response to
 * the page, so axios reports a network error with no `response` and no
 * status, and a 413 check reads nothing: the over-limit card never shows and
 * the person is told nothing. A response-less failure of an upload is
 * therefore read as the over-limit case.
 *
 * The cost of that reading is a genuinely dropped connection being called
 * "too large". It is bounded: the dialog's own 30-second no-movement watch
 * owns the dropped-connection case and its card wins — this is only consulted
 * for a request that failed while it was still moving, which a rejected body
 * is and a dead line is not.
 */
export function uploadRefusedAsTooLarge(error: unknown): boolean {
  if (isRequestTooLarge(error)) return true

  // Both shapes count as "it reached the server": the client's normalised
  // `status`, and the raw axios `response.status` a caller might pass on. A
  // refusal that answered with any status at all is not this case, whatever
  // that status was.
  const raw = (error as { response?: { status?: unknown } } | null)?.response

  return errorStatus(error) === null && typeof raw?.status !== "number"
}

export const institutionMediaApi = {
  /**
   * A playable link for ONE item, minted now.
   *
   * The listing carries no url on purpose: it is every row the reader can see,
   * and a signed link is a bearer credential that cannot be recalled once it
   * leaves. Asking per item keeps the number of live credentials to the ones
   * somebody actually opened.
   *
   * Two refusals, both of which the viewer already draws: 409 when there is
   * nothing behind the row yet, and 503 MEDIA_STORAGE_NOT_CONFIGURED when the
   * estate has no object storage at all — which, today, is every item. See
   * openRefusalIsDrawn above for which of the two a caller is looking at.
   */
  open: (id: number) =>
    apiClient
      .get<{
        data: { id: number; kind: string; url: string; expiresAt: string }
      }>(`/institution/media/${id}/open`, AUTH)
      .then((r) => r.data),

  /**
   * THE ENVELOPE AND NOT JUST `data`, because B160 §6 puts `reason` beside it.
   *
   * This used to be `.then((r) => r.data ?? [])`, which discarded everything
   * the envelope carried. `reason` is a statement about the whole read — why
   * the shelf is empty — and an empty `data` is precisely when there is no row
   * to hang it on, so it cannot live inside the array.
   *
   * `reason` is ABSENT rather than null when there is nothing to explain, so
   * it is normalised to null here and every caller can test one thing.
   */
  list: () =>
    apiClient
      .get<{
        data: WireMediaItem[]
        reason?: string
      }>("/institution/media", AUTH)
      .then((r) => ({ items: r.data ?? [], reason: r.reason ?? null })),

  /**
   * Put a recording on this institution's shelf, reporting how far the body
   * has actually got.
   *
   * FormData rather than JSON because the file goes with it; the client
   * strips its own Content-Type for FormData so the multipart boundary
   * survives. The tenant is never a parameter — an institution cannot deliver
   * estate-wide, which is Qverse's to do — and `levels` is mandatory server
   * side, because an item with no level reaches every student in the school.
   *
   * `timeout: 0` on purpose. The client's 10-second default is a
   * whole-request timeout, and a 32 MB lecture on a Lagos connection is still
   * climbing at ten seconds — axios would abort an upload that is going fine.
   * The modal's 30-second no-movement watch guards this instead, because it
   * measures the thing that actually goes wrong.
   */
  upload: (payload: {
    title: string
    levels: MediaLevel[]
    courseId: number | null
    file: File
    /** Whole percent of the body sent so far, on every transport event. */
    onProgress?: (percent: number) => void
  }): Promise<WireMediaItem> => {
    const body = new FormData()

    body.append("title", payload.title)
    payload.levels.forEach((l) => body.append("levels[]", l))

    if (payload.courseId !== null)
      body.append("courseId", String(payload.courseId))

    body.append("file", payload.file)

    return apiClient
      .post<{ data: WireMediaItem }, FormData>("/institution/media", body, {
        ...AUTH,
        timeout: 0,
        onUploadProgress: (event) =>
          payload.onProgress?.(uploadPercent(event.loaded, event.total)),
      })
      .then((r) => r.data)
  },

  /**
   * Clear a failed upload off the shelf.
   *
   * Failed items only, and the institution's own only — both refused
   * server-side. Returns the title so the notice can name what went.
   */
  remove: (id: string) =>
    apiClient
      .delete<{ data: { title: string } }>(`/institution/media/${id}`, AUTH)
      .then((r) => r.data),
}

/**
 * Why a student's shelf is empty, when the reason is their rung rather than
 * the library — B160 §6. Mirrors
 * `InstitutionMediaController::REASON_LEVEL_NOT_MAPPED`.
 *
 * Media is targeted by the platform's own seven-member level vocabulary, so a
 * rung a school invented for itself — a polytechnic's ND1 — answers to none
 * of it. The shelf goes empty and this says so.
 */
export const LEVEL_NOT_MAPPED = "LEVEL_NOT_MAPPED"

export const institutionMediaQueryOptions = {
  list: () => ({
    queryKey: ["institution", "media"] as const,
    queryFn: () => institutionMediaApi.list(),
  }),
}
