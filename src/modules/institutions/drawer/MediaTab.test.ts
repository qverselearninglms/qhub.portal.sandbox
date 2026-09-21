import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  byLine,
  MEDIA_TAB_FOOTNOTE,
  mediaSubtitle,
  mediaTabOffered,
  targetCell,
} from "@/modules/institutions/drawer/MediaTab"

describe("the subtitle under the tab title", () => {
  it("reads as the draft writes it (MI:6852)", () => {
    expect(mediaSubtitle(9)).toBe(
      "9 items · video, audio and PDF · uploaded from the platform media library"
    )
  })

  it("no longer says where the media was targeted", () => {
    // The shipped line described the targeting — "Uploaded from the library
    // and targeted here, or to all institutions" — which the TARGET cell now
    // says per row, and left the count nowhere on the tab.
    expect(mediaSubtitle(0)).not.toMatch(/targeted/)
    expect(mediaSubtitle(41)).toMatch(/^41 items · /)
  })
})

describe("the TARGET cell", () => {
  it("prefixes an estate-wide item with the draft's marker (MI:6860)", () => {
    expect(
      targetCell({ estateWide: true, levelLabels: ["Year 1", "Year 2"] })
    ).toBe("All institutions · Year 1 · Year 2")
  })

  it("leaves a school's own upload as its levels alone", () => {
    expect(targetCell({ estateWide: false, levelLabels: ["Year 3"] })).toBe(
      "Year 3"
    )
  })

  it("never ends on a separator with nothing after it", () => {
    // Estate-wide with no level recorded: the prefix is the whole answer.
    expect(targetCell({ estateWide: true, levelLabels: [] })).toBe(
      "All institutions"
    )
  })

  it("says nothing it does not know", () => {
    expect(targetCell({ estateWide: false, levelLabels: [] })).toBe("—")
  })
})

describe("the row's by-line", () => {
  it("credits the tutor and names the uploader (G21)", () => {
    expect(byLine({ tutor: "Dr. F. Adeyemi", uploadedBy: "A. Rivera" })).toBe(
      "Dr. F. Adeyemi · uploaded by A. Rivera"
    )
  })

  it("says plainly when no tutor was credited", () => {
    expect(byLine({ tutor: null, uploadedBy: "T. Musa" })).toBe(
      "Uploaded by T. Musa · no tutor credited"
    )
  })

  it("never claims an uploader it was not told", () => {
    expect(byLine({ tutor: "Prof. C. Okonkwo", uploadedBy: null })).toBe(
      "Prof. C. Okonkwo"
    )
    expect(byLine({ tutor: null, uploadedBy: null })).toBe("—")
    expect(byLine({ tutor: "", uploadedBy: "" })).toBe("—")
  })

  it("carries no estate-wide marker: that moved to the TARGET cell", () => {
    expect(byLine({ tutor: null, uploadedBy: "A. Rivera" })).not.toMatch(
      /all institutions/i
    )
  })
})

describe("whether the drawer offers its Media tab (D-42)", () => {
  it("does not offer it once the API says object storage is off", () => {
    expect(mediaTabOffered(false)).toBe(false)
  })

  it("offers it when storage is configured", () => {
    expect(mediaTabOffered(true)).toBe(true)
  })

  it("keeps it when the API has not sent the flag: silence is not 'off'", () => {
    expect(mediaTabOffered(undefined)).toBe(true)
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * tab. The functions above are tested directly; this guards the other half —
 * that the tab hands them its data and draws what they return.
 */
describe("the tab's wiring", () => {
  const source = (file: string) =>
    readFileSync(path.resolve(process.cwd(), file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const code = source("src/modules/institutions/drawer/MediaTab.tsx")

  it("draws the subtitle from the whole shelf's total, once it is known", () => {
    expect(code).toMatch(
      /shelf !== undefined && \(\s*<div[\s\S]{0,120}\{mediaSubtitle\(shelf\.meta\.total\)\}/
    )
    expect(code).not.toMatch(/Uploaded from the library and targeted here/)
  })

  it("counts the shelf with a query the chips do not touch (MI:6852)", () => {
    // The draft builds the subtitle from a list filtered only by institution
    // and the rows from one that adds the type filter (MI:6858), so the
    // count must not come off the kind-filtered query: with Audio pressed
    // that would have the tab call three audio files "video, audio and PDF".
    expect(code).not.toMatch(/mediaSubtitle\(data\.meta\.total\)/)
    expect(code).toMatch(
      /const \{ data: shelf \} = useMediaLibrary\(\{\s*institution: tenantId,\s*perPage: 1,\s*\}\)/
    )
    // Nothing named kind between that query's opening and its close.
    expect(
      /const \{ data: shelf \} = useMediaLibrary\(\{([\s\S]*?)\}\)/.exec(
        code
      )?.[1]
    ).not.toMatch(/kind/)
  })

  it("draws the TARGET cell through targetCell", () => {
    expect(code).toMatch(/\{targetCell\(m\)\}/)
    expect(code).not.toMatch(/\{m\.levelLabels\.join/)
  })

  it("draws the by-line through byLine, with no estate-wide suffix", () => {
    expect(code).toMatch(/\{byLine\(m\)\}/)
    expect(code).not.toMatch(/all institutions" : ""/)
    expect(code).not.toMatch(/\{m\.uploadedBy \?\? "—"\}/)
  })

  it("draws SIZE · LENGTH through the library's one cell (G19)", () => {
    // Imported rather than copied: the null/undefined duration that printed
    // "NaNm" is guarded in exactly one place.
    expect(code).toMatch(
      /import \{ sizeLength \} from "@\/modules\/platform-media\/components\/MediaLibrary"/
    )
    expect(code).toMatch(/\{sizeLength\(m\)\}/)
    expect(code).not.toMatch(/function formatBytes/)
  })

  it("stands the tab down when object storage is off (D-42)", () => {
    expect(code).toMatch(
      /if \(!mediaTabOffered\(counts\?\.mediaStorageConfigured\)\) return null/
    )
    // After every hook — both list queries, not just the first: React calls
    // them in the same order on every render.
    expect(code.lastIndexOf("useMediaLibrary({")).toBeLessThan(
      code.indexOf("mediaTabOffered(counts?.mediaStorageConfigured)")
    )
  })

  it("leaves the previous kind's rows behind when a chip is pressed", () => {
    // useMediaLibrary's placeholder only holds a page turn, so the rows are
    // simply absent while the next kind loads — and the empty state stays
    // down until the answer is in, rather than flashing "Nothing here yet".
    expect(code).toMatch(/!isPending && rows\.length === 0/)
  })

  it("keeps the drawn footnote, with the apostrophe the canvas draws", () => {
    expect(MEDIA_TAB_FOOTNOTE).toBe(
      "Delivery follows the level targeting · opening any item from the tenant side is written to the school's audit log"
    )
    expect(code).toMatch(/\{MEDIA_TAB_FOOTNOTE\}/)
    expect(code).not.toMatch(/&rsquo;/)
  })

  it("keeps the drawn title, chips and empty state", () => {
    expect(code).toMatch(/Media attached to this school/)
    expect(code).toMatch(/\{ key: "VIDEO", label: "Video" \}/)
    expect(code).toMatch(
      /Nothing here yet — media uploaded from the library and targeted to\s+this school \(or to all institutions\) appears here\./
    )
  })

  it("takes the Media item off the drawer menu with the same gate", () => {
    const menu = source("src/modules/institutions/drawer/DrawerMenu.tsx")

    expect(menu).toMatch(
      /item\.key !== "media" \|\| mediaTabOffered\(counts\?\.mediaStorageConfigured\)/
    )
    expect(menu).toMatch(/\{items\.map\(\(item\) => \{/)
  })
})
