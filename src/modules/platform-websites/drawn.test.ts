import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  SOCIAL_LABELS,
  SOCIAL_PLACEHOLDER,
  domainLabel,
  domainTone,
  nothingToPublish,
  publishLabel,
  publishTone,
} from "@/modules/platform-websites/drawn"

/**
 * THE WEBSITE BUILDER'S DRAWN COPY — `Website Builder.dc.html`, bundle 165.
 *
 * ===================================================================
 * THREE OF THESE REPLACE A RAW WIRE VALUE THAT WAS REACHING THE SCREEN
 * ===================================================================
 * The social rows printed their wire KEY, so an operator read "linkedin" and
 * "x". The custom-domain row printed the service's CONSTANT, so an operator
 * read `WAITING_FOR_DNS` with an underscore. And the publish button said a
 * bare "Publish" where the canvas names the version the press produces.
 *
 * None of them had a test. This pane is 1,494 lines and carried 24, so the
 * nine strings corrected alongside this file all changed without reddening
 * anything — which is the argument for the file rather than a note about it.
 */

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-websites/components/WebsiteBuilder.tsx"
  ),
  "utf8"
)
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
  /(^|[^:"'`])\/\/.*$/gm,
  "$1"
)

describe("the social rows", () => {
  it("names each network as `socF` names it", () => {
    // :216 — the canvas pairs every wire key with its own capitalisation.
    expect(SOCIAL_LABELS).toEqual({
      facebook: "Facebook",
      instagram: "Instagram",
      linkedin: "LinkedIn",
      x: "X",
    })
  })

  it("falls through to the key for a network Design has not named", () => {
    // So a network the backend gains still renders, readably, rather than
    // vanishing — `providerName()`'s rule for gateways, applied here.
    expect(SOCIAL_LABELS["threads"] ?? "threads").toBe("threads")
  })

  it("carries the drawn placeholder", () => {
    expect(SOCIAL_PLACEHOLDER).toBe("Leave empty to hide")
  })

  it("is wired, and the raw key no longer reaches the label", () => {
    expect(CODE).toContain("label={SOCIAL_LABELS[network] ?? network}")
    expect(CODE).not.toContain("<Field key={network} label={network}>")
    expect(CODE).toContain('placeholder="Leave empty to hide"')
  })
})

describe("the custom domain's four drawn states", () => {
  /*
   * THE ONE THAT MATTERED. `TenantSiteService::DOMAIN_WAITING` is
   * `'WAITING_FOR_DNS'` and the card printed the constant, so an operator read
   * an underscore. The other three labels happen to equal their constants,
   * which is exactly why the one that does not went unnoticed — a test that
   * only checked CONNECTED would have passed throughout.
   */
  it("spaces the one the wire spells with underscores", () => {
    expect(domainLabel("WAITING_FOR_DNS")).toBe("WAITING FOR DNS")
    expect(domainLabel("WAITING_FOR_DNS")).not.toContain("_")
  })

  it("carries the other three, which the wire happens to match", () => {
    expect(domainLabel("NONE")).toBe("NONE")
    expect(domainLabel("CONNECTED")).toBe("CONNECTED")
    expect(domainLabel("INVALID")).toBe("INVALID")
  })

  it("tones each as :218 draws it", () => {
    expect(domainTone("NONE")).toBe("var(--txt3)")
    expect(domainTone("WAITING_FOR_DNS")).toBe("var(--warn)")
    expect(domainTone("CONNECTED")).toBe("var(--accent)")
    expect(domainTone("INVALID")).toBe("var(--neg)")
  })

  it("prints an unknown status rather than swallowing it", () => {
    // A state the backend gains is a thing an operator should see, not a
    // blank: it is the one case where the raw value IS the honest answer.
    expect(domainLabel("DELEGATED")).toBe("DELEGATED")
    expect(domainTone("DELEGATED")).toBe("var(--txt3)")
  })

  it("is wired, and the constant no longer reaches the screen", () => {
    expect(CODE).toContain("domainLabel(site.domain.custom.status)")
    expect(CODE).not.toContain(
      "{site.domain.custom.host} — {site.domain.custom.status}"
    )
  })
})

describe("the publish button", () => {
  /*
   * `pubLabel` (:177) names the version the press PRODUCES, not the one that
   * is live — with v3 live it reads "Publish v4". An operator can then tell a
   * second press from a first, which a bare "Publish" cannot.
   */
  it("names the version the press will produce", () => {
    expect(publishLabel(3)).toBe("Publish v4")
    expect(publishLabel(0)).toBe("Publish v1")
  })

  it("is a bare verb before the first publish", () => {
    expect(publishLabel(null)).toBe("Publish")
  })

  it("greys when the draft matches what is live", () => {
    // `pubBg` (:177) — the visual half of "Nothing to publish" being a real
    // state rather than a dialog that opens on nothing.
    expect(publishTone(true)).toBe("var(--accent)")
    expect(publishTone(false)).toBe("var(--txt4)")
  })

  it("says nothing to publish against the live version by number", () => {
    expect(nothingToPublish(3)).toBe(
      "Nothing to publish — the draft matches v3."
    )
  })

  it("is wired, and the bare label is gone", () => {
    expect(CODE).toContain("publishLabel(site.liveVersion)")
    expect(CODE).not.toMatch(/>\s*Publish\s*<\/Btn>/)
  })
})

describe("the header's saved line", () => {
  /*
   * `savedLine` (:172) is `"Saved " + HH:MM`, and the EMPTY STRING when
   * nothing has been saved — the canvas draws no "not saved" sentence at all.
   * Both shipped strings were invented, and the second put a line on screen
   * where the drawing puts none.
   */
  it("is Saved and a clock, with no day and no verb", () => {
    expect(CODE).toContain("Saved {clockWat(site.draftSavedAt)}")
  })

  /*
   * A SECOND "Draft saved" SURVIVES, DELIBERATELY, and it is not this line.
   * It sits beside the inspector's "Save section" button — and that BUTTON is
   * itself undrawn: `Website Builder.dc.html:171` has every field's `onChange`
   * call `act()` directly, so the canvas has no Save buttons at all and no
   * line beside one. Both go together when the autosave item lands; removing
   * the line now would leave a Save button with no feedback, which is worse
   * than either state. Pinned so the pair cannot be half-done and forgotten.
   */
  it("leaves the inspector's own saved line alone until autosave lands", () => {
    expect(CODE).toContain("Draft saved {dayTimeWat(site.draftSavedAt)}")
    expect(CODE).toContain('"Save section"')
  })

  it("draws nothing at all when nothing has been saved", () => {
    expect(CODE).not.toContain("Draft not saved yet")
    expect(CODE).toContain("site.draftSavedAt !== null && (")
  })
})

describe("the headings and labels the canvas spells differently", () => {
  it("calls the palette what :90 calls it", () => {
    expect(CODE).toContain(">Colour theme</div>")
    expect(CODE).not.toContain(">Palette</div>")
  })

  it("calls the contact block what :98 calls it", () => {
    expect(CODE).toContain(">Contact details</div>")
    expect(CODE).not.toContain(">Contact</div>")
  })

  it("names the second device Phone, as `devs` does", () => {
    expect(CODE).toContain('["Desktop", "Phone"] as const')
    // Including every reader of it — the preview's width and scale both
    // compared against the undrawn word.
    expect(CODE).not.toContain('"Mobile"')
  })

  it("labels a version `v3`, not `Version 3`", () => {
    expect(CODE).toContain("v{version.version}")
    expect(CODE).not.toContain("Version {version.version}")
  })

  it("carries :111's empty state verbatim, subject and all", () => {
    // The shipped line had moved the subject from "the site" to "the public
    // site" and reordered the clause into the passive.
    expect(CODE).toContain(
      "Nothing published yet. The site isn&apos;t live until you publish the"
    )
    expect(CODE).not.toContain("The public site says it")
  })
})
