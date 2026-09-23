import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { consoleNavItems } from "@/modules/institutions/components/PlatformShell"
import {
  mediaStorageOff,
  NO_OBJECT_STORAGE,
} from "@/modules/platform-media/components/UploadMediaDialog"

/**
 * Object storage off, across the console (bundle 67 ruling 27,
 * README:1515-1518).
 *
 * The ruling overturns D-42, which HID the Media nav item, the drawer's Media
 * tab and the upload control whenever the API said the estate had no object
 * storage. Hidden leaves nothing on screen that can explain itself: an
 * operator reads a console short one section and cannot tell a missing
 * permission from missing infrastructure. Show and explain replaces it —
 * the library carries the Tier-3 placard, the drawer tab carries the same
 * one-liner, and the upload control is withheld with the reason as its
 * caption.
 *
 * This suite has no JSX runner (vitest.config.ts), so the predicate is
 * exercised directly and each surface is read as source: what matters here is
 * that four files stopped removing things and started saying why.
 */
const source = (file: string) =>
  readFileSync(path.resolve(process.cwd(), file), "utf8")

const shell = source("src/modules/institutions/components/PlatformShell.tsx")
const menu = source("src/modules/institutions/drawer/DrawerMenu.tsx")
const tab = source("src/modules/institutions/drawer/MediaTab.tsx")
const library = source("src/modules/platform-media/components/MediaLibrary.tsx")

const ALL = () => true

describe("the one answer every media surface reads", () => {
  it("is true only when the API has said storage is not configured", () => {
    expect(mediaStorageOff(false)).toBe(true)
    expect(mediaStorageOff(true)).toBe(false)
  })

  it("is false while the API has not sent the flag: silence is not 'off'", () => {
    // Undefined is an older API, not a configured off. Every surface below is
    // left exactly as it is today rather than placarded — the reading D-42
    // had, and the one half of it the ruling keeps.
    expect(mediaStorageOff(undefined)).toBe(false)
  })

  it("is the same sentence everywhere, in the ruling's words", () => {
    expect(NO_OBJECT_STORAGE).toBe("no object storage provisioned")
  })
})

describe("the console nav (README:1515-1518 over D-42)", () => {
  it("lists Media library whatever the estate's storage is doing", () => {
    const labels = consoleNavItems(ALL).map((item) => item.label)

    expect(labels).toContain("Media library")
  })

  it("has no storage argument left to drop it on", () => {
    // The item cannot be filtered out on any reading of the flag, because the
    // flag no longer reaches this function.
    expect(consoleNavItems).toHaveLength(1)
    expect(shell).not.toMatch(/mediaStorageConfigured === false/)
    expect(shell).toMatch(/consoleNavItems\(can\)/)
  })
})

describe("the console library with no shelf behind it", () => {
  it("stands the Tier-3 placard where the strip and the list would be", () => {
    expect(library).toMatch(
      /if \(mediaStorageOff\(counts\?\.mediaStorageConfigured\)\) \{/
    )
    expect(library).toMatch(/<StorageOffPlacard \/>/)
  })

  it("draws that placard dimmed and dashed, as the infrastructure tab does", () => {
    const placard = /function StorageOffPlacard\(\) \{[\s\S]*?\n\}/.exec(
      library
    )?.[0]

    expect(placard).toMatch(/border: "1\.5px dashed var\(--line-strong\)"/)
    expect(placard).toMatch(/borderRadius: 16/)
    expect(placard).toMatch(/opacity: 0\.75/)
    expect(placard).toMatch(/\{NO_OBJECT_STORAGE\}/)
  })

  it("keeps the page's heading on the placard screen", () => {
    // Only the shelf is missing, not the section: the title and the sentence
    // under it are drawn once and rendered on both shapes of the page.
    expect(library).toMatch(/function LibraryHeading\(\) \{/)
    expect(library.match(/<LibraryHeading \/>/g)).toHaveLength(2)
    expect(library.match(/Media library\n/g)).toHaveLength(1)
  })

  it("withholds the Upload media button instead of removing it", () => {
    const withheld = /function UploadWithheld\(\) \{[\s\S]*?\n\}/.exec(
      library
    )?.[0]

    // The console's unarmed treatment (ConfirmProvider's affirmative that is
    // not reachable yet): --line-strong ground, --txt4 label, cursor default.
    expect(withheld).toMatch(/disabled/)
    expect(withheld).toMatch(/background: "var\(--line-strong\)"/)
    expect(withheld).toMatch(/color: "var\(--txt4\)"/)
    expect(withheld).toMatch(/cursor: "default"/)
    // Still the drawn control: same label, same geometry as the live one.
    expect(withheld).toMatch(/Upload media/)
    expect(withheld).toMatch(/padding: "11px 18px"/)
    expect(withheld).toMatch(/borderRadius: 11/)
    // And the reason underneath it.
    expect(withheld).toMatch(/\{NO_OBJECT_STORAGE\}/)
  })

  it("no longer hides anything on this page", () => {
    expect(library).not.toMatch(/uploadControlHidden/)
    // The live button has its own unconditional place in the header.
    expect(library).toMatch(/onClick=\{\(\) => setUploading\(true\)\}/)
  })
})

describe("the drawer's Media tab", () => {
  it("is offered unconditionally — the menu has no media clause left", () => {
    expect(menu).not.toMatch(/mediaTabOffered/)
    expect(menu).not.toMatch(/item\.key !== "media"/)
    expect(menu).toMatch(/\{ITEMS\.map\(\(item\) => \{/)
  })

  it("opens and carries the same one-liner", () => {
    expect(tab).not.toMatch(/return null/)
    expect(tab).toMatch(
      /if \(mediaStorageOff\(counts\?\.mediaStorageConfigured\)\) \{/
    )
    expect(tab).toMatch(/\{NO_OBJECT_STORAGE\}/)
    // The tab's own title stays above it: the section exists, the shelf does
    // not.
    expect(tab).toMatch(/Media attached to this school/)
  })

  it("reads the estate's answer after its hooks, never between them", () => {
    // React calls hooks in the same order on every render, so the early
    // return sits below both list queries.
    expect(tab.lastIndexOf("useMediaLibrary({")).toBeLessThan(
      tab.indexOf("mediaStorageOff(counts?.mediaStorageConfigured)")
    )
  })
})

describe("what D-42 left behind", () => {
  it("is a citation in a comment, never a gate in the code", () => {
    // The old decision may still be named — the comments explain what was
    // overturned — but only where the ruling that overturned it is named
    // beside it, so no comment justifies behaviour the code no longer has.
    for (const code of [shell, menu, tab, library]) {
      if (/D-42/.test(code)) expect(code).toMatch(/README:1515-1518/)
    }

    // And the gates themselves are gone: the flag does not reach the nav or
    // the drawer menu at all, and neither predicate that removed a control
    // still exists.
    expect(shell).not.toMatch(/mediaStorageConfigured/)
    expect(menu).not.toMatch(/mediaStorageConfigured/)
    expect(tab).not.toMatch(/mediaTabOffered/)
    expect(library).not.toMatch(/uploadControlHidden/)
  })
})
