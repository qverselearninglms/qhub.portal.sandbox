import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The media library's page reaches the wire.
 *
 * The server paginates (Laravel reads `page` off the query string), so a list
 * call that drops the page serves page one forever and nothing past the first
 * eight items can be reached.
 */
const { get, request, getAxiosInstance } = vi.hoisted(() => {
  const request = vi.fn()

  return {
    get: vi.fn(),
    request,
    getAxiosInstance: vi.fn(() => ({ request })),
  }
})

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, getAxiosInstance },
}))

import {
  isRequestTooLarge,
  mediaService,
  UPLOAD_CEILING_BYTES,
  uploadPercent,
} from "@/modules/platform-media/services/media.service"

describe("mediaService.list", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({ data: [], meta: {} })
  })

  it("sends the page it is asked for", async () => {
    await mediaService.list({ institution: "", perPage: 8, page: 2 })

    expect(get).toHaveBeenCalledWith("/platform/media", {
      access_token: true,
      params: { institution: "", perPage: 8, page: 2 },
    })
  })

  it("sends it alongside the filters", async () => {
    await mediaService.list({
      institution: 4,
      search: "GST 103",
      perPage: 8,
      page: 3,
    })

    expect(get).toHaveBeenCalledWith("/platform/media", {
      access_token: true,
      params: { institution: 4, search: "GST 103", perPage: 8, page: 3 },
    })
  })
})

describe("the 32 MB request ceiling", () => {
  it("is the web server's ceiling, in bytes", () => {
    // The dialog prints "32 MB" (MI:1826); this is the number behind it.
    expect(UPLOAD_CEILING_BYTES).toBe(33_554_432)
    expect(UPLOAD_CEILING_BYTES).toBe(32 * 1024 * 1024)
  })
})

describe("the server's own refusal of an over-sized body", () => {
  it("reads a 413 off the client's normalised error", () => {
    // apiClient's interceptor throws ApiClientError, which flattens the
    // response status onto the error itself.
    expect(isRequestTooLarge({ status: 413 })).toBe(true)
  })

  it("reads a 413 off a raw axios failure too", () => {
    expect(isRequestTooLarge({ response: { status: 413 } })).toBe(true)
  })

  it("is not any other failure", () => {
    // Every one of these keeps the dialog on the form with its toast; only a
    // 413 may claim "nothing was uploaded because the file is too large".
    expect(isRequestTooLarge({ status: 422 })).toBe(false)
    expect(isRequestTooLarge({ status: 503 })).toBe(false)
    expect(isRequestTooLarge({ response: { status: 500 } })).toBe(false)
    expect(isRequestTooLarge(new Error("Network Error"))).toBe(false)
    expect(isRequestTooLarge(null)).toBe(false)
    expect(isRequestTooLarge(undefined)).toBe(false)
    expect(isRequestTooLarge("413")).toBe(false)
  })
})

describe("the percentage behind the bar", () => {
  it("is the share of the body that has actually gone out", () => {
    expect(uploadPercent(0, 200)).toBe(0)
    expect(uploadPercent(50, 200)).toBe(25)
    expect(uploadPercent(200, 200)).toBe(100)
  })

  it("never reads 100% while bytes are still in flight", () => {
    // Floored, not rounded: 99.6% of a 32 MB body is 130 KB still to send.
    expect(uploadPercent(33_420_000, 33_554_432)).toBe(99)
  })

  it("stays inside the bar when the transport over-reports", () => {
    expect(uploadPercent(-10, 200)).toBe(0)
    expect(uploadPercent(240, 200)).toBe(100)
  })

  it("says nothing rather than guessing when the body cannot be measured", () => {
    expect(uploadPercent(1_000, undefined)).toBe(0)
    expect(uploadPercent(1_000, 0)).toBe(0)
  })
})

describe("mediaService.upload", () => {
  const payload = () => ({
    title: "GST 103 — Week 4",
    institutionId: 4 as const,
    levels: ["YEAR_1"],
    courseId: null,
    tutorId: null,
    file: new File(["x"], "week-4.mp4", { type: "video/mp4" }),
  })

  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ data: { data: { id: 9, title: "GST 103" } } })
  })

  /** The config the service handed axios for the last upload. */
  const sent = () =>
    request.mock.calls[0]?.[0] as {
      url?: string
      method?: string
      timeout?: number
      _accessToken?: boolean
      onUploadProgress?: (e: { loaded: number; total?: number }) => void
    }

  it("posts the multipart body through the shared instance", async () => {
    await mediaService.upload(payload())

    // The same axios instance apiClient.post uses, so the bearer, the
    // FormData Content-Type strip and the 401 refresh all still apply.
    expect(getAxiosInstance).toHaveBeenCalled()
    expect(sent().url).toBe("/platform/media")
    expect(sent().method).toBe("POST")
    expect(request.mock.calls[0][0].data).toBeInstanceOf(FormData)
    expect(sent()._accessToken).toBe(true)
  })

  it("drives the bar from the transport, not from a timer", async () => {
    const seen: number[] = []

    await mediaService.upload({ ...payload(), onProgress: (p) => seen.push(p) })

    const onUploadProgress = sent().onUploadProgress

    expect(onUploadProgress).toBeTypeOf("function")

    onUploadProgress?.({ loaded: 0, total: 400 })
    onUploadProgress?.({ loaded: 100, total: 400 })
    onUploadProgress?.({ loaded: 400, total: 400 })

    expect(seen).toEqual([0, 25, 100])
  })

  it("survives a caller with nothing to report progress to", async () => {
    await mediaService.upload(payload())

    expect(() =>
      sent().onUploadProgress?.({ loaded: 1, total: 2 })
    ).not.toThrow()
  })

  it("lets a slow upload finish rather than timing it out at ten seconds", async () => {
    await mediaService.upload(payload())

    // The client's 10s default is a whole-request timeout; a 32 MB lecture is
    // still climbing at ten seconds. The dialog's no-movement watch guards it.
    expect(sent().timeout).toBe(0)
  })

  it("unwraps the created item", async () => {
    await expect(mediaService.upload(payload())).resolves.toEqual({
      id: 9,
      title: "GST 103",
    })
  })
})
