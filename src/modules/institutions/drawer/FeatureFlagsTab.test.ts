import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The Feature flags tab says three things about a switch, and all three had
 * drifted from the draft.
 *
 * The badge on a non-default state was uppercased on both halves — "ON ·
 * DEFAULT OFF" — which reads as two shouted states of equal weight rather than
 * a state and the default it departs from; the draft draws "ON · default off"
 * (MI:7119). The header counted "{on} of {all} on", leaving a bare preposition
 * to say what was being counted, where the draft says "features enabled"
 * (MI:7095, 7119). And the prerequisite note printed the catalogue's keys —
 * `live_classes` — on a screen where nothing else writes a key down; the draft
 * prints the names (MI:7122), the same way the server's refusals do.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/modules/platform-controls/hooks/use-controls", () => ({
  useInstitutionFeatures: () => ({ data: catalogue, isPending: false }),
  useSetFeature: () => ({ isPending: false, mutate: vi.fn() }),
}))

import {
  FeatureFlagsTab,
  dependencyNote,
  featuresEnabledLine,
  nonDefaultBadge,
} from "@/modules/institutions/drawer/FeatureFlagsTab"
import type { InstitutionFeature } from "@/modules/platform-controls/types"

function feature(over: Partial<InstitutionFeature> = {}): InstitutionFeature {
  return {
    key: "live_classes",
    label: "Live classes",
    category: "Teaching",
    dependencies: [],
    defaultEnabled: true,
    enabled: true,
    explicit: true,
    ...over,
  }
}

const catalogue: InstitutionFeature[] = [
  // On though the catalogue ships it off.
  feature({
    key: "proctoring",
    label: "Proctoring",
    category: "Assessment",
    defaultEnabled: false,
    enabled: true,
  }),
  // Off though the catalogue ships it on.
  feature({
    key: "media_library",
    label: "Media library",
    category: "Teaching",
    defaultEnabled: true,
    enabled: false,
  }),
  // The default state, and the one row that names a prerequisite.
  feature({ dependencies: ["media_library"] }),
]

const markup = renderToStaticMarkup(
  createElement(FeatureFlagsTab, { tenantId: 7 })
)

describe("the non-default badge", () => {
  it("says a switch is on where the catalogue ships it off", () => {
    expect(nonDefaultBadge({ enabled: true, defaultEnabled: false })).toBe(
      "ON · default off"
    )
  })

  it("says a switch is off where the catalogue ships it on", () => {
    expect(nonDefaultBadge({ enabled: false, defaultEnabled: true })).toBe(
      "OFF · default on"
    )
  })

  it("badges nothing when the state is the default one", () => {
    expect(nonDefaultBadge({ enabled: true, defaultEnabled: true })).toBeNull()
    expect(
      nonDefaultBadge({ enabled: false, defaultEnabled: false })
    ).toBeNull()
  })

  it("renders both badges in the drawn case, and neither shouted", () => {
    expect(markup).toContain("ON · default off")
    expect(markup).toContain("OFF · default on")
    expect(markup).not.toContain("DEFAULT OFF")
    expect(markup).not.toContain("DEFAULT ON")
  })

  it("leaves the default row unbadged", () => {
    expect(markup.match(/default o(n|ff)/g)).toHaveLength(2)
  })

  it("is not uppercased back by a text transform", () => {
    expect(markup).not.toContain("text-transform")
  })
})

describe("the header count", () => {
  it("says what is being counted, and what a change does", () => {
    expect(featuresEnabledLine(2, 3)).toBe(
      "2 of 3 features enabled · changes apply immediately and are logged"
    )
  })

  it("counts the catalogue the tab is showing", () => {
    expect(markup).toContain(
      "2 of 3 features enabled · changes apply immediately and are logged"
    )
    expect(markup).not.toContain("2 of 3 on ·")
  })
})

describe("the prerequisite note", () => {
  it("names the feature a switch depends on", () => {
    expect(
      dependencyNote(
        ["media_library"],
        new Map([["media_library", "Media library"]])
      )
    ).toBe("needs Media library")
  })

  it("lists several as the draft does", () => {
    expect(
      dependencyNote(
        ["a", "b"],
        new Map([
          ["a", "Media library"],
          ["b", "Proctoring"],
        ])
      )
    ).toBe("needs Media library, Proctoring")
  })

  it("falls back to the key rather than inventing a name for it", () => {
    expect(dependencyNote(["ghost"], new Map())).toBe("needs ghost")
  })

  it("says nothing for a switch that rests on nothing", () => {
    expect(dependencyNote([], new Map())).toBeNull()
  })

  it("no longer prints the catalogue's keys on the row", () => {
    expect(markup).toContain("needs Media library")
    expect(markup).not.toContain("needs media_library")
  })
})
