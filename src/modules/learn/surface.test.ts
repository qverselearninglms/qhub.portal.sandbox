import { describe, expect, it } from "vitest"

import { onLessonsSurface } from "@/modules/learn/surface"

/**
 * The lessons surface has two doors, and both must open the same rooms.
 *
 * The bug this pins: the hub was served from both, while the module page and
 * the lesson viewer it drills into were served from only one. Opening either
 * from a course reached through the sidebar rail unmounted the hub and drew
 * nothing in its place.
 */
describe("onLessonsSurface", () => {
  it("is on for the Courses view, whatever tab a course was last left on", () => {
    // The rail's Courses entry does not go through a course, so courseTab is
    // whatever the last visited course left behind. It must not matter.
    expect(onLessonsSurface("lessons", "lessons")).toBe(true)
    expect(onLessonsSurface("lessons", "media")).toBe(true)
    expect(onLessonsSurface("lessons", "grades")).toBe(true)
  })

  it("is on for a course's own Lessons tab — the second door", () => {
    expect(onLessonsSurface("course", "lessons")).toBe(true)
  })

  it("is off for a course's other tabs, which draw their own panels", () => {
    expect(onLessonsSurface("course", "media")).toBe(false)
    expect(onLessonsSurface("course", "grades")).toBe(false)
  })

  it("is off everywhere else, so no other view can draw a lesson", () => {
    const elsewhere = [
      "home",
      "live",
      "disc",
      "assess",
      "medialib",
      "grades",
      "announce",
      "msgs",
    ] as const

    for (const view of elsewhere) {
      expect(onLessonsSurface(view, "lessons")).toBe(false)
    }
  })
})
