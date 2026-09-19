import { describe, expect, it, vi } from "vitest"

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

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), delete: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { openRefusalIsDrawn } from "./institutionMediaApi"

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
