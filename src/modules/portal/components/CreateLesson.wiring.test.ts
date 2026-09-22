import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { nextModuleTitle } from "@/modules/portal/components/CreateLesson"

/**
 * The composer's modules, now that they come from the course.
 *
 * They were `{ "CSC 201": 2, "CSC 305": 3 }` — the canvas's two codes — so a
 * real course offered "Module 1" and "Module 2" whatever it was taught in,
 * and a lesson filed under one named a module that did not exist. The chips
 * are the course's own now, and "+ New module" appends past them.
 *
 * W4-CW-1's suite covers the composer's gate and its struck copy; this covers
 * only what the wiring changed, so the two files do not both own one surface.
 */

const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the name a new module takes", () => {
  it("is the next number past the course's own modules", () => {
    expect(nextModuleTitle(["Module 1", "Module 2"])).toBe("Module 3")
  })

  it("is 'Module 1' on a course nothing is filed under yet", () => {
    expect(nextModuleTitle([])).toBe("Module 1")
  })

  it("skips a number the course has already used under another count", () => {
    // Two modules, one of them already called "Module 3": the count alone
    // would hand back a name that is on screen twice.
    expect(nextModuleTitle(["Module 1", "Module 3"])).toBe("Module 4")
  })

  it("counts past modules whose names are not numbers at all", () => {
    expect(nextModuleTitle(["Foundations", "Week 4 revision"])).toBe("Module 3")
  })
})

describe("the fixture the chips were derived from", () => {
  it("is gone — the canvas's two codes are not in the composer", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).not.toMatch(/BASE_MODULES/)
    expect(source).not.toMatch(/CSC 201/)
    expect(source).not.toMatch(/CSC 305/)
  })

  it("is replaced by the course's own authored modules", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).toMatch(
      /coursewareQueryOptions\.authored\(offeringId \?\? 0\)/
    )
    expect(source).toMatch(/authoredQuery\.data\?\.modules/)
  })

  it("hands the wiring the ids it needs, resolved where they were picked", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).toMatch(/offeringId,\n\s+moduleId,/)
  })
})
