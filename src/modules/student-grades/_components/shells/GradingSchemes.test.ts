import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { GradingScheme } from "@/modules/student-grades/types/grades.types"

/**
 * The grading schemes page draws only what GET /academic/grading-schemes
 * actually answers.
 *
 * LEG-01 found this surface calling a proposed `/grading-schemes` contract
 * that routes/api/academic.php never registered: a list, a create and an
 * add-scale, all three 404ing on every institution. academic.php registers
 * one grading-scheme route, under a different prefix and read-only by design
 * (GradingSchemeController's own docblock says so), so the list is repointed
 * and the two writes are gone with the buttons and dialogs that fed them.
 *
 * What that leaves has to degrade rather than invent. The controller does not
 * serialise `is_active` or the scheme's scales, and the old markup read both
 * as facts — `!scheme.isActive` would have branded every scheme "Inactive"
 * off an absent field, and the scales block would have told the reader "No
 * scales yet." about schemes whose scales are simply not on the wire.
 *
 * Rendered to markup rather than probed, following the grade detail modal
 * test next door: what is on trial is what the card prints.
 */

const scheme = (over: Partial<GradingScheme> = {}): GradingScheme => ({
  id: 1,
  name: "WAEC 9-Point",
  schemeType: "SIMPLE_AVERAGE",
  passMark: 40,
  caWeightPercent: 30,
  examWeightPercent: 70,
  ...over,
})

const listed = vi.hoisted(() => ({ current: [] as GradingScheme[] }))

vi.mock("@/modules/student-grades/hooks/use-grading-schemes", () => ({
  useGradingSchemes: () => ({ data: listed.current, isLoading: false }),
}))

async function draw(schemes: GradingScheme[]): Promise<string> {
  listed.current = schemes

  const { default: GradingSchemesPage } = await import("./GradingSchemes")

  return renderToStaticMarkup(createElement(GradingSchemesPage, {}))
}

describe("the grading schemes page", () => {
  it("draws the scheme it was given", async () => {
    // The guard: every assertion below is about absence, so an empty render
    // would pass all of them vacuously.
    const markup = await draw([scheme()])

    expect(markup).toContain("WAEC 9-Point")
    expect(markup).toContain("Simple Average")
  })

  it("offers no control that would post to a route the API does not have", async () => {
    const markup = await draw([scheme()])

    expect(markup).not.toContain("New Scheme")
    expect(markup).not.toContain(">Add<")
  })

  it("does not brand a scheme inactive off a field the wire does not carry", async () => {
    // GradingSchemeController::index serialises id, name, type, the two
    // weights, passMark, maxGradePoint, showsGpa and hasClassification —
    // no is_active. Absent must not read as false.
    const markup = await draw([scheme()])

    expect(markup).not.toContain("Inactive")
  })

  it("still shows Inactive when the wire says so", async () => {
    const markup = await draw([scheme({ isActive: false })])

    expect(markup).toContain("Inactive")
  })

  it("does not claim a scheme has no scales when its scales are simply not on the wire", async () => {
    const markup = await draw([scheme()])

    expect(markup).not.toContain("No scales yet")
    expect(markup).not.toContain("Scales")
  })

  it("draws the scales when they do arrive", async () => {
    const markup = await draw([
      scheme({
        gradeScales: [
          {
            id: 4,
            grade: "A1",
            minScore: 75,
            maxScore: 100,
            gradePoint: 1,
            description: "Excellent",
            color: "text-emerald-600",
          },
        ],
      }),
    ])

    expect(markup).toContain("Scales")
    expect(markup).toContain("A1")
    expect(markup).toContain("75")
  })
})
