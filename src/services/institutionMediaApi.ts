import { errorCode, errorStatus } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"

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

  list: () =>
    apiClient
      .get<{ data: WireMediaItem[] }>("/institution/media", AUTH)
      .then((r) => r.data ?? []),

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

export const institutionMediaQueryOptions = {
  list: () => ({
    queryKey: ["institution", "media"] as const,
    queryFn: () => institutionMediaApi.list(),
  }),
}
