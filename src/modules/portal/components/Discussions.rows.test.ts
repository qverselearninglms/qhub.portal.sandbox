import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  rowIndent,
  rowScoreable,
} from "@/modules/portal/components/Discussions"

/**
 * The lecturer's thread drawer, now that it draws replies.
 *
 * A reply IS taking part (D21, README 1290-1291), so a reply row is the same
 * row as a post — indented under a hairline bar, scored with the same chips.
 * The drawer used to render top-level posts only and say "· 3 replies" under
 * them, which named contributions it then refused to show or mark.
 */

const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("where a reply row sits", () => {
  it("is 26px in, behind a hairline bar (IP:2506-2507)", () => {
    expect(rowIndent(true)).toEqual({
      marginLeft: 26,
      borderLeft: "2px solid var(--line-strong)",
      paddingLeft: 10,
    })
  })

  it("leaves a post exactly where it was", () => {
    expect(rowIndent(false)).toEqual({
      marginLeft: 0,
      borderLeft: "none",
      paddingLeft: 0,
    })
  })
})

describe("which rows carry score chips", () => {
  it("offers them to a replier, like any other student", () => {
    expect(rowScoreable(true, 4)).toBe(true)
  })

  it("withholds them from the lecturer's own contribution", () => {
    // No studentId: they are not scored, and the server refuses the Save.
    expect(rowScoreable(true, null)).toBe(false)
    expect(rowScoreable(true, undefined)).toBe(false)
  })

  it("withholds them from an ungraded thread", () => {
    expect(rowScoreable(false, 4)).toBe(false)
  })
})

describe("the scoring call a chip makes", () => {
  const source = code("modules/portal/components/Discussions.tsx")

  it("is one renderer for posts and replies alike", () => {
    // One chip block, reached through rowScoreable — a reply row cannot be
    // excluded from scoring without excluding posters too.
    expect(source.match(/rowScoreable\(d\.graded, p\.studentId\)/g)).toEqual([
      "rowScoreable(d.graded, p.studentId)",
    ])
    expect(source).not.toMatch(/p\.isReply\s*(&&|\?|===|!==)/)
  })

  it("names the row's own student, on the thread the row is in", () => {
    expect(source).toMatch(/onScore\(d\.id, p\.studentId!, v\)/)
  })

  it("draws the indent on the row the chips are on", () => {
    expect(source).toMatch(/const indent = rowIndent\(p\.isReply\)/)
    expect(source).toMatch(/marginLeft: indent\.marginLeft/)
    expect(source).toMatch(/borderLeft: indent\.borderLeft/)
  })
})

describe("what the drawer is keyed on", () => {
  const source = code("modules/portal/components/Discussions.tsx")

  it("opens a thread by its identity, not its title", () => {
    // Threads now span every course this lecturer teaches, and two courses
    // can each run "Introduce yourself" — on the title, both drawers opened
    // together and React saw one key twice.
    expect(source).not.toMatch(/open === d\.title/)
    expect(source).not.toMatch(/: d\.title\)/)
    expect(source).not.toMatch(/key=\{d\.title\}/)
    expect(source).toMatch(/open === d\.id/)
    expect(source).toMatch(/key=\{d\.id\}/)
  })

  it("keys a row on the post it is, not on who wrote it", () => {
    // A student who posts and then replies holds two rows.
    expect(source).not.toMatch(/key=\{p\.name\}/)
    expect(source).toMatch(/key=\{p\.id\}/)
  })
})
