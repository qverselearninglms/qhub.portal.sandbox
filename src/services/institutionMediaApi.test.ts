import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Which refusals of "open this item" the learn shelf swallows.
 *
 * The viewer draws its own card for an item with nothing behind it. A notice
 * raised alongside that card states the same fact twice, so the page swallows
 * the refusals the card already covers and shows the rest.
 *
 * The membership test is what this file pins. It used to be a substring of the
 * server's sentence, which meant a reworded refusal silently changed which
 * branch a student landed on — and that is what happened: a typed 503 for an
 * estate with no object storage arrived carrying an operator's configuration
 * sentence, missed the "not playable" substring, and reached the bell on top
 * of the card. The code and the status are the contract; the words are not.
 */

const { post } = vi.hoisted(() => ({ post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), delete: vi.fn(), post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import {
  institutionMediaApi,
  levelKeyForNumericValue,
  openRefusalIsDrawn,
  uploadRefusedAsTooLarge,
} from "./institutionMediaApi"

/**
 * What `apiClient` hands a caller: the status, the whole body on `data`, and
 * the body's top-level message copied onto `message`.
 */
const refusal = (
  status: number,
  body: Record<string, unknown>
): { status: number; data: Record<string, unknown>; message: string } => ({
  status,
  data: body,
  message: typeof body.message === "string" ? body.message : "",
})

/** GET /institution/media/{id}/open, storage off. */
const STORAGE_OFF = refusal(503, {
  message: "Media storage is not set up yet, so this item cannot be opened.",
  error: { code: "MEDIA_STORAGE_NOT_CONFIGURED" },
})

/** GET /institution/media/{id}/open, a row with no object behind it. */
const NOT_PLAYABLE = refusal(409, {
  message: "That item is not playable yet.",
})

describe("openRefusalIsDrawn", () => {
  it("swallows storage-off, which the viewer's card already covers", () => {
    expect(openRefusalIsDrawn(STORAGE_OFF)).toBe(true)
  })

  it("swallows the 409 for a row with nothing behind it", () => {
    expect(openRefusalIsDrawn(NOT_PLAYABLE)).toBe(true)
  })

  it("reads the code, not the sentence — a reworded 503 is still swallowed", () => {
    const reworded = refusal(503, {
      message: "Storage is unavailable.",
      error: { code: "MEDIA_STORAGE_NOT_CONFIGURED" },
    })

    expect(openRefusalIsDrawn(reworded)).toBe(true)
  })

  it("does not swallow on the words alone", () => {
    const impostor = refusal(500, {
      message: "That item is not playable yet.",
    })

    expect(openRefusalIsDrawn(impostor)).toBe(false)
  })

  it("does not swallow every 503 — only the storage-off code", () => {
    const other = refusal(503, {
      message: "The service is down for maintenance.",
      error: { code: "MAINTENANCE" },
    })

    expect(openRefusalIsDrawn(other)).toBe(false)
  })

  it("shows the refusals that are the student's own — not theirs, not there", () => {
    expect(
      openRefusalIsDrawn(
        refusal(403, { message: "That is not available to this account." })
      )
    ).toBe(false)

    expect(
      openRefusalIsDrawn(
        refusal(404, { message: "That item is not available." })
      )
    ).toBe(false)

    expect(
      openRefusalIsDrawn(refusal(401, { message: "Sign in to continue." }))
    ).toBe(false)
  })

  it("shows a failure that never reached the server", () => {
    expect(openRefusalIsDrawn(new Error("Network Error"))).toBe(false)
    expect(openRefusalIsDrawn(null)).toBe(false)
    expect(openRefusalIsDrawn(undefined)).toBe(false)
  })

  it("ignores a bare string error, which carries no code", () => {
    expect(
      openRefusalIsDrawn(
        refusal(503, { success: false, error: "MEDIA_STORAGE_NOT_CONFIGURED" })
      )
    ).toBe(false)
  })
})

/**
 * The upload the portal's modal sends.
 *
 * The modal used to invent a file size with `Math.random()` and run its bar
 * off a timer, and POST /institution/media had been waiting behind it. What
 * this pins is the two things that were fake: a real multipart body, and a bar
 * driven by the transport's own bytes.
 */
describe("institutionMediaApi.upload", () => {
  const payload = (): Parameters<typeof institutionMediaApi.upload>[0] => ({
    title: "Week 6: Normalisation, worked examples",
    levels: ["YEAR_2"],
    courseId: 41,
    file: new File(["x"], "week-6.mp4", { type: "video/mp4" }),
  })

  beforeEach(() => {
    post.mockReset()
    post.mockResolvedValue({ data: { id: 9, title: "Week 6" } })
  })

  /** What the service handed the client for the last upload. */
  const sent = () => ({
    url: post.mock.calls[0]?.[0] as string,
    body: post.mock.calls[0]?.[1] as FormData,
    opts: post.mock.calls[0]?.[2] as {
      access_token?: boolean
      timeout?: number
      onUploadProgress?: (e: { loaded: number; total?: number }) => void
    },
  })

  it("posts a multipart body to the institution's own shelf", async () => {
    await institutionMediaApi.upload(payload())

    expect(sent().url).toBe("/institution/media")
    expect(sent().body).toBeInstanceOf(FormData)
    expect(sent().opts.access_token).toBe(true)
  })

  it("sends the title, the target level and the course the chips picked", async () => {
    await institutionMediaApi.upload(payload())

    const body = sent().body

    expect(body.get("title")).toBe("Week 6: Normalisation, worked examples")
    // The array form Laravel validates as `levels.*`.
    expect(body.getAll("levels[]")).toEqual(["YEAR_2"])
    expect(body.get("courseId")).toBe("41")
    expect(body.get("file")).toBeInstanceOf(File)
  })

  it("leaves courseId off entirely rather than sending a null", async () => {
    await institutionMediaApi.upload({ ...payload(), courseId: null })

    expect(sent().body.has("courseId")).toBe(false)
  })

  it("never sends a tenant — an institution cannot deliver estate-wide", async () => {
    await institutionMediaApi.upload(payload())

    expect(sent().body.has("institutionId")).toBe(false)
  })

  it("drives the bar from the transport, not from a timer", async () => {
    const seen: number[] = []

    await institutionMediaApi.upload({
      ...payload(),
      onProgress: (p) => seen.push(p),
    })

    const onUploadProgress = sent().opts.onUploadProgress

    expect(onUploadProgress).toBeTypeOf("function")

    onUploadProgress?.({ loaded: 0, total: 400 })
    onUploadProgress?.({ loaded: 100, total: 400 })
    onUploadProgress?.({ loaded: 398, total: 400 })
    onUploadProgress?.({ loaded: 400, total: 400 })

    // Floored, so the line never reads 100% while bytes are still in flight.
    expect(seen).toEqual([0, 25, 99, 100])
  })

  it("survives a caller with nothing to report progress to", async () => {
    await institutionMediaApi.upload(payload())

    expect(() =>
      sent().opts.onUploadProgress?.({ loaded: 1, total: 2 })
    ).not.toThrow()
  })

  it("lets a slow upload finish rather than timing it out at ten seconds", async () => {
    await institutionMediaApi.upload(payload())

    // The client's 10s default is a whole-request timeout; a 32 MB lecture on
    // a Lagos connection is still climbing at ten seconds. The modal's
    // no-movement watch guards it instead.
    expect(sent().opts.timeout).toBe(0)
  })

  it("unwraps the created row, which is the shelf's own shape", async () => {
    await expect(institutionMediaApi.upload(payload())).resolves.toEqual({
      id: 9,
      title: "Week 6",
    })
  })
})

/**
 * The bridge between a school's own levels and the platform's vocabulary.
 *
 * The same ladder the server reads it by (MediaItem::NUMERIC_KEYS). A guessed
 * key is an upload delivered to the wrong cohort, so anything off the ladder
 * is null and the modal refuses to send rather than choosing for somebody.
 */
describe("levelKeyForNumericValue", () => {
  it("maps the seven rungs the platform has words for", () => {
    expect(levelKeyForNumericValue(100)).toBe("YEAR_1")
    expect(levelKeyForNumericValue(200)).toBe("YEAR_2")
    expect(levelKeyForNumericValue(300)).toBe("YEAR_3")
    expect(levelKeyForNumericValue(400)).toBe("YEAR_4")
    expect(levelKeyForNumericValue(500)).toBe("YEAR_5")
    expect(levelKeyForNumericValue(600)).toBe("YEAR_6")
    expect(levelKeyForNumericValue(700)).toBe("POSTGRADUATE")
  })

  it("has no word for a rung an institution invented for itself", () => {
    expect(levelKeyForNumericValue(250)).toBe(null)
    expect(levelKeyForNumericValue(800)).toBe(null)
    expect(levelKeyForNumericValue(0)).toBe(null)
  })

  it("says nothing for a course whose level did not come back", () => {
    expect(levelKeyForNumericValue(null)).toBe(null)
    expect(levelKeyForNumericValue(undefined)).toBe(null)
  })
})

/**
 * Which failures of an upload the over-limit card is for.
 *
 * nginx refuses an oversized body from its own error page, which does not run
 * the application's CORS middleware — so the browser withholds the response
 * and axios reports a failure with no status at all. A 413 check reads nothing
 * there, and the card that explains what to do never shows.
 */
describe("uploadRefusedAsTooLarge", () => {
  it("reads a 413 off the client's normalised error", () => {
    expect(uploadRefusedAsTooLarge({ status: 413 })).toBe(true)
  })

  it("reads a 413 off a raw axios failure too", () => {
    expect(uploadRefusedAsTooLarge({ response: { status: 413 } })).toBe(true)
  })

  it("reads the CORS-less 413 that arrives carrying nothing", () => {
    expect(uploadRefusedAsTooLarge(new Error("Network Error"))).toBe(true)
    expect(uploadRefusedAsTooLarge({ message: "Network Error" })).toBe(true)
  })

  it("is not a refusal the server actually answered", () => {
    // Each of these puts the form back; only the two above may claim the file
    // was too large and nothing was stored.
    expect(uploadRefusedAsTooLarge({ status: 422 })).toBe(false)
    expect(uploadRefusedAsTooLarge({ status: 403 })).toBe(false)
    expect(
      uploadRefusedAsTooLarge({
        status: 503,
        data: { error: { code: "MEDIA_STORAGE_NOT_CONFIGURED" } },
      })
    ).toBe(false)
    expect(uploadRefusedAsTooLarge({ response: { status: 500 } })).toBe(false)
  })
})
