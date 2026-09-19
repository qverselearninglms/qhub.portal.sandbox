import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * useQuery hands its options straight back, so the library hook's own
 * options can be read and exercised without a React renderer. Everything
 * else in the library stays real; no hook is called anywhere but in the
 * placeholder suite at the foot of this file.
 */
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: (options: unknown) => options,
}))

import {
  MEDIA_PER_PAGE,
  MEDIA_VIEW_START,
  mediaListParams,
  pageLabel,
  refilter,
  sizeLength,
  turnPage,
  type MediaFilters,
} from "@/modules/platform-media/components/MediaLibrary"
import {
  mediaKeys,
  useMediaLibrary,
} from "@/modules/platform-media/hooks/use-media"
import type { MediaItem } from "@/modules/platform-media/types"

const GB = 1024 ** 3

describe("the SIZE · LENGTH cell", () => {
  it("shows the size alone while the length is unmeasured (null)", () => {
    const cell = sizeLength({ bytes: 1.8 * GB, durationSeconds: null })

    expect(cell).toBe("1.8 GB")
    expect(cell).not.toMatch(/NaN/)
  })

  it("does not print NaN for a payload that omits durationSeconds", () => {
    // The console API sent no durationSeconds at all, so the client saw
    // undefined — and `!== null` let it through as "… · NaNm".
    const wire = { bytes: 940 * 1024 ** 2 } as Pick<
      MediaItem,
      "bytes" | "durationSeconds"
    >

    const cell = sizeLength(wire)

    expect(cell).toBe("940 MB")
    expect(cell).not.toMatch(/NaN/)
  })

  it("adds the measured length in the draft's shape", () => {
    expect(sizeLength({ bytes: 1.8 * GB, durationSeconds: 6120 })).toBe(
      "1.8 GB · 1h 42m"
    )
    expect(sizeLength({ bytes: 940 * 1024 ** 2, durationSeconds: 3480 })).toBe(
      "940 MB · 58m"
    )
  })

  it("never reads 60m: the hour carries", () => {
    // A second under the hour. Rounding the leftover seconds on their own
    // printed "60m" here, and "1h 60m" for 7190 — the bogus value G19 rules
    // out of this cell, reachable as soon as the encoder measures a length.
    expect(sizeLength({ bytes: 1.8 * GB, durationSeconds: 3599 })).toBe(
      "1.8 GB · 1h 0m"
    )
    expect(sizeLength({ bytes: 940 * 1024 ** 2, durationSeconds: 7190 })).toBe(
      "940 MB · 2h 0m"
    )
  })

  it("rounds a length under a minute up to 1m", () => {
    expect(sizeLength({ bytes: 12 * 1024 ** 2, durationSeconds: 59 })).toBe(
      "12 MB · 1m"
    )
  })
})

const ALL: MediaFilters = { institution: "", search: "" }

describe("the page the library is on", () => {
  it("opens on the whole library, page one", () => {
    expect(MEDIA_VIEW_START).toEqual({ filters: ALL, page: 1 })
  })

  it("turns within the first and last page", () => {
    const start = MEDIA_VIEW_START

    expect(turnPage(start, 3, 5)).toEqual({ filters: ALL, page: 3 })
    expect(turnPage({ filters: ALL, page: 5 }, 6, 5).page).toBe(5)
    expect(turnPage(start, 0, 5).page).toBe(1)
  })

  it("keeps the filters when a page is turned", () => {
    const narrowed = { filters: { institution: 7, search: "csc" }, page: 1 }

    expect(turnPage(narrowed, 2, 4)).toEqual({
      filters: { institution: 7, search: "csc" },
      page: 2,
    })
  })

  it("starts again at page one when the search changes", () => {
    const onThree = turnPage(MEDIA_VIEW_START, 3, 5)

    expect(refilter(onThree, { search: "csc" })).toEqual({
      filters: { institution: "", search: "csc" },
      page: 1,
    })
  })

  it("starts again at page one when the institution filter changes", () => {
    const onFour = turnPage(MEDIA_VIEW_START, 4, 5)

    expect(refilter(onFour, { institution: 7 })).toEqual({
      filters: { institution: 7, search: "" },
      page: 1,
    })
  })

  it("stays on page one when the search is put back", () => {
    // Page 3 of 5, type a letter, clear it again: the draft (MI:7630) lands
    // on page one both times, not back on page 3.
    const onThree = turnPage(MEDIA_VIEW_START, 3, 5)
    const typed = refilter(onThree, { search: "x" })
    const cleared = refilter(typed, { search: "" })

    expect(typed.page).toBe(1)
    expect(cleared).toEqual({ filters: ALL, page: 1 })
  })

  it("stays on page one when the institution filter is put back", () => {
    // Page 3 of 5, pick a school, go back to All institutions (MI:7631).
    const onThree = turnPage(MEDIA_VIEW_START, 3, 5)
    const picked = refilter(onThree, { institution: 7 })
    const back = refilter(picked, { institution: "" })

    expect(picked.page).toBe(1)
    expect(back).toEqual({ filters: ALL, page: 1 })
  })

  it("changes one filter without dropping the other", () => {
    const narrowed = { filters: { institution: 7, search: "csc" }, page: 2 }

    expect(refilter(narrowed, { search: "gst" }).filters).toEqual({
      institution: 7,
      search: "gst",
    })
    expect(refilter(narrowed, { institution: "" }).filters).toEqual({
      institution: "",
      search: "csc",
    })
  })
})

describe("the request for a page", () => {
  it("sends the page it is on, eight to a page", () => {
    expect(mediaListParams(ALL, 2)).toEqual({
      institution: "",
      search: undefined,
      perPage: 8,
      page: 2,
    })
    expect(MEDIA_PER_PAGE).toBe(8)
  })

  it("carries the filters alongside the page", () => {
    expect(
      mediaListParams({ institution: 4, search: "  GST 103 " }, 3)
    ).toEqual({ institution: 4, search: "GST 103", perPage: 8, page: 3 })
  })
})

describe("the pager label", () => {
  it("reads as drawn", () => {
    expect(pageLabel(2, 3)).toBe("Page 2 of 3")
    expect(pageLabel(1, 1)).toBe("Page 1 of 1")
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * view. The functions above are tested directly; this guards the other half —
 * that the view still hands them its state and draws what they return.
 */
describe("the view's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-media/components/MediaLibrary.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("asks for the page it is on, under the current filters", () => {
    expect(code).toMatch(/const \{ filters, page \} = view/)
    expect(code).toMatch(
      /useMediaLibrary\(\s*mediaListParams\(filters, page\)\s*\)/
    )
  })

  it("keeps the filters and the page in one state", () => {
    expect(code).toMatch(/useState<MediaView>\(MEDIA_VIEW_START\)/)
    // No separate search/institution state that could drift from the page.
    expect(code).not.toMatch(/setSearch|setInstitution/)
  })

  it("starts again at page one from both filter controls", () => {
    expect(code).toMatch(
      /value=\{filters\.search\}\s+onChange=\{\(e\) =>\s+setView\(refilter\(view, \{ search: e\.target\.value \}\)\)/
    )
    expect(code).toMatch(
      /value=\{filters\.institution\}\s+onChange=\{\(e\) =>\s+setView\(\s*refilter\(view, \{\s*institution:/
    )
  })

  it("turns and clamps through turnPage, never against a placeholder", () => {
    expect(code).toMatch(/setView\(turnPage\(view, next, lastPage\)\)/)
    expect(code).toMatch(
      /if \(data !== undefined && !isPlaceholderData && page > lastPage\) \{\s+setView\(turnPage\(view, page, lastPage\)\)/
    )
  })

  it("draws the SIZE · LENGTH cell through sizeLength", () => {
    expect(code).toMatch(/\{sizeLength\(m\)\}/)
    expect(code).not.toMatch(/durationSeconds !== null/)
  })

  it("draws the pager: label, Prev and Next", () => {
    expect(code).toMatch(/\{pageLabel\(page, lastPage\)\}/)
    expect(code).toMatch(/label="Prev"\s+disabled=\{page <= 1\}/)
    expect(code).toMatch(/label="Next"\s+disabled=\{page >= lastPage\}/)
  })
})

/**
 * The placeholder that holds a page on screen while the next one loads.
 *
 * It reads the previous request's params back off the query key, so both
 * halves are worth checking: that the key still carries them, and that the
 * hook only holds on when the page alone changed. Every useMediaLibrary
 * caller shares this option — the institution drawer's MediaTab included,
 * where a held answer would leave the previous kind's rows under the chip
 * just pressed.
 */
describe("the list's placeholder", () => {
  type MediaQueryOptions = {
    placeholderData: (
      previous: unknown,
      previousQuery: { queryKey: readonly unknown[] } | undefined
    ) => unknown
  }

  /** The shelf being looked at: one school, one kind, eight to a page. */
  const asked = {
    institution: 7 as number | "",
    kind: "VIDEO",
    search: "csc",
    perPage: 8,
    page: 2,
  }

  /** What the query cache holds for a request that was made earlier. */
  const earlier = (params: Partial<typeof asked>) => ({
    queryKey: mediaKeys.list({ ...asked, ...params }),
  })

  /** The hook's placeholderData option, for the shelf being asked for. */
  const placeholder = (params: Partial<typeof asked> = {}) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks -- not a render: useQuery is mocked above, so this reads back the options the hook builds
    (useMediaLibrary({ ...asked, ...params }) as unknown as MediaQueryOptions)
      .placeholderData

  it("puts the params where the placeholder reads them", () => {
    const params = mediaListParams({ institution: 7, search: "csc" }, 2)

    expect(mediaKeys.list(params)[2]).toBe(params)
  })

  it("holds the page being left on screen while the next one lands", () => {
    expect(placeholder()("PAGE ONE", earlier({ page: 1 }))).toBe("PAGE ONE")
  })

  it("lets go when a kind chip is pressed", () => {
    // The institution drawer's MediaTab shares this hook. Holding on here
    // left the previous kind's rows under the chip just pressed.
    expect(placeholder({ kind: "AUDIO" })("VIDEO ROWS", earlier({}))).toBe(
      undefined
    )
  })

  it("lets go when the institution, the search or the page size changes", () => {
    expect(placeholder()("OTHER", earlier({ institution: 9 }))).toBe(undefined)
    expect(placeholder()("OTHER", earlier({ search: "gst" }))).toBe(undefined)
    expect(placeholder()("OTHER", earlier({ perPage: 32 }))).toBe(undefined)
  })

  it("has nothing to hold on the first request", () => {
    expect(placeholder()(undefined, undefined)).toBe(undefined)
  })

  it("still takes the page the console asks for", () => {
    const hook = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/platform-media/hooks/use-media.ts"
      ),
      "utf8"
    )

    expect(hook).toMatch(/perPage\?: number\s+page\?: number/)
  })
})
