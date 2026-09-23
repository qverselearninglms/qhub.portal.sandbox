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
  byLine,
  countLabel,
  mediaListParams,
  mediaStatStrip,
  pageLabel,
  refilter,
  sizeLength,
  turnPage,
  type MediaFilters,
} from "@/modules/platform-media/components/MediaLibrary"
import { mediaStorageOff } from "@/modules/platform-media/components/UploadMediaDialog"
import {
  mediaKeys,
  useMediaLibrary,
} from "@/modules/platform-media/hooks/use-media"
import type { MediaItem, MediaStats } from "@/modules/platform-media/types"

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

describe("the stat strip", () => {
  /** What the console API sends with a page of the library. */
  const STATS: MediaStats = {
    videos: 9,
    videosThisWeek: 2,
    storageBytes: 12.4 * GB,
    processing: 1,
    institutionsCovered: 6,
    estateWide: 3,
  }

  it("carries the draft's four labels, in the drawn order", () => {
    expect(mediaStatStrip(STATS).map((c) => c.label)).toEqual([
      "Videos in the library",
      "Storage used",
      "Transcoding now",
      "Institutions covered",
    ])
  })

  it("carries the drawn deltas, the video count's one measured", () => {
    expect(mediaStatStrip(STATS).map((c) => c.delta)).toEqual([
      "+2 this week",
      "of tenant media pool",
      "flips to READY",
      "targeted delivery",
    ])
  })

  it("reads the delta off the key the API sends it under", () => {
    // The handshake with the console API: the seven-day count arrives as
    // meta.stats.videosThisWeek. Read under any other name the delta is a
    // silent "+0 this week" on a library that gained five videos.
    const busy = mediaStatStrip({ ...STATS, videosThisWeek: 5 })

    expect(busy[0]?.delta).toBe("+5 this week")
    expect(mediaStatStrip({ ...STATS, videosThisWeek: 0 })[0]?.delta).toBe(
      "+0 this week"
    )
  })

  it("counts the delta over the same population as the figure", () => {
    // "+2 this week" under "9": both are videos. The strip is read as one
    // sentence, and a delta counting every kind would put "+5 this week"
    // under a library of two videos.
    const [videos] = mediaStatStrip(STATS)

    expect(videos?.value).toBe("9")
    expect(videos?.delta).toBe("+2 this week")
  })

  it("shows the storage figure through the library's own formatter", () => {
    // The same formatter as the SIZE · LENGTH cells, which drops the decimal
    // from ten units up — so the draft's seeded "12.4 GB" reads "12 GB" here.
    // Left as the rows have it rather than given this one cell a rule of its
    // own; the rounding belongs to whoever owns formatBytes.
    expect(mediaStatStrip(STATS)[1]?.value).toBe("12 GB")
    expect(mediaStatStrip({ ...STATS, storageBytes: 8.2 * GB })[1]?.value).toBe(
      "8.2 GB"
    )
  })

  it("tones the transcoding figure only while something is encoding", () => {
    expect(mediaStatStrip(STATS)[2]).toMatchObject({
      value: "1",
      tone: "var(--warn)",
    })
    expect(mediaStatStrip({ ...STATS, processing: 0 })[2]?.tone).toBe(undefined)
  })

  it("gives the last slot to the drawn delta, not the estate-wide count", () => {
    // G20: "targeted delivery" is what the draft sets there. Estate-wide
    // reach is stated on the rows that have it, not summed in the strip.
    expect(JSON.stringify(mediaStatStrip(STATS))).not.toMatch(/estate-wide/i)
  })

  it("reads zeros, not NaN, before the first page lands", () => {
    const strip = mediaStatStrip(undefined)

    expect(strip.map((c) => c.value)).toEqual(["0", "0 MB", "0", "0"])
    expect(strip[0]?.delta).toBe("+0 this week")
    expect(JSON.stringify(strip)).not.toMatch(/NaN|undefined/)
  })
})

describe("the count beside the layout toggle", () => {
  it("reads as drawn: what is on the page, of what matches", () => {
    expect(countLabel(8, 37)).toBe("8 of 37 videos")
  })

  it("keeps the draft's wording for one and for none", () => {
    expect(countLabel(1, 1)).toBe("1 of 1 videos")
    expect(countLabel(0, 0)).toBe("0 of 0 videos")
  })
})

describe("the row's by-line", () => {
  it("credits the tutor and names the uploader", () => {
    expect(byLine({ tutor: "Dr. F. Adeyemi", uploadedBy: "A. Rivera" })).toBe(
      "Dr. F. Adeyemi · uploaded by A. Rivera"
    )
  })

  it("says so plainly when no tutor was credited", () => {
    expect(byLine({ tutor: null, uploadedBy: "T. Musa" })).toBe(
      "Uploaded by T. Musa · no tutor credited"
    )
    expect(byLine({ tutor: "", uploadedBy: "T. Musa" })).toBe(
      "Uploaded by T. Musa · no tutor credited"
    )
  })

  it("names the tutor alone when the uploader is unknown", () => {
    expect(byLine({ tutor: "Prof. C. Okonkwo", uploadedBy: null })).toBe(
      "Prof. C. Okonkwo"
    )
  })

  it("renders an em-dash when neither is known", () => {
    expect(byLine({ tutor: null, uploadedBy: null })).toBe("—")
    expect(byLine({ tutor: "", uploadedBy: "" })).toBe("—")
  })

  it("never invents a credit or an uploader", () => {
    const line = byLine({ tutor: null, uploadedBy: "A. Rivera" })

    expect(line).not.toMatch(/null|undefined/)
    expect(byLine({ tutor: "Dr. B. Lawal", uploadedBy: null })).not.toMatch(
      /uploaded by/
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

  it("draws the same size · length on the grid card", () => {
    // The card printed the size alone; the draft's card (MI:1713) carries
    // both, as the row does.
    expect(code.match(/\{sizeLength\(m\)\}/g)).toHaveLength(2)
    expect(code).not.toMatch(/formatBytes\(m\.bytes\)/)
  })

  it("draws the strip from the answer's own stats", () => {
    expect(code).toMatch(/const strip = mediaStatStrip\(data\?\.meta\.stats\)/)
    expect(code).toMatch(/strip\.map\(\(cell, i\) => \(/)
    expect(code).toMatch(/<Stat key=\{cell\.label\} cell=\{cell\}/)
    // No labels left inline where they could drift from the strip.
    expect(code).not.toMatch(/label="Videos in library"|label="Processing now"/)
  })

  it("draws each cell's figure and delta", () => {
    expect(code).toMatch(/\{value\}/)
    expect(code).toMatch(/\{delta\}/)
    expect(code).not.toMatch(/\{note\}/)
  })

  it("counts through countLabel, not as bare items", () => {
    expect(code).toMatch(/\{countLabel\(rows\.length, total\)\}/)
    expect(code).not.toMatch(/item\{total === 1/)
  })

  it("draws the by-line through byLine on every row", () => {
    expect(code).toMatch(/\{byLine\(m\)\}/)
    expect(code).not.toMatch(/\{m\.uploadedBy \?\? "—"\}/)
  })

  it("gives the layout toggle its drawn glyphs and divider", () => {
    expect(code).toMatch(/label="List"\s+glyph="list"/)
    expect(code).toMatch(/label="Grid"\s+glyph="grid"\s+divider/)
    expect(code).toMatch(/d="M4 6h16M4 12h16M4 18h16"/)
    expect(code).toMatch(/<rect x="13\.5" y="13\.5" width="6\.5"/)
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

describe("the Upload media control when object storage is off (ruling 27)", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-media/components/MediaLibrary.tsx"
    ),
    "utf8"
  )

  it("reads the estate as off when the API says storage is not configured", () => {
    expect(mediaStorageOff(false)).toBe(true)
  })

  it("leaves the control alone when storage is configured", () => {
    expect(mediaStorageOff(true)).toBe(false)
  })

  it("leaves the control alone when the API does not send the flag", () => {
    // Fail open, deliberately: an API that has not started sending the flag
    // must not placard an upload that works. The nav item and the drawer tab
    // read it the same way.
    expect(mediaStorageOff(undefined)).toBe(false)
  })

  it("withholds the drawn button rather than removing it", () => {
    // D-42 wrapped the button in `{!uploadControlHidden(…) && (`, which left
    // nothing on screen to explain itself. Ruling 27 (README:1515-1518) keeps
    // the control and unarms it.
    expect(code).not.toMatch(/uploadControlHidden/)
    expect(code).toMatch(
      /if \(mediaStorageOff\(counts\?\.mediaStorageConfigured\)\) \{/
    )
    expect(code).toMatch(/<UploadWithheld \/>/)
    // The live control keeps its own unconditional place in the header.
    expect(code).toMatch(/onClick=\{\(\) => setUploading\(true\)\}/)
  })

  it("reads the flag from the shell's own nav-counts query", () => {
    // Same hook and same query key as PlatformShell, so this is the cached
    // answer rather than a second request for the same numbers.
    expect(code).toMatch(
      /import \{ useNavCounts \} from "@\/modules\/platform-nav\/use-nav-counts"/
    )
    expect(code).toMatch(/const \{ data: counts \} = useNavCounts\(true\)/)
  })
})
