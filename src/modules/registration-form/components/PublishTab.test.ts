import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * PUBLISH & SHARE ON TWO HOSTS — B143 §6.
 *
 * The first test to RENDER this tab. Its pure helpers were covered from the
 * start (`publish-tab.test.ts`), but nothing mounted the component, so what
 * the tab actually draws for each host was unasserted — and §6 is entirely a
 * statement about that.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const mocks = vi.hoisted(() => ({
  host: {
    current: { kind: "registry" } as
      | { kind: "registry" }
      | { kind: "console"; tenantId: number },
  },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("sonner", () => ({ toast: { error: () => {}, success: () => {} } }))

/**
 * THE HOST IS MOCKED AT THE CONTEXT READ, not supplied through the provider.
 *
 * `createElement(Provider, { host, children })` was the first shape and it is
 * a lint error (`react/no-children-prop`); passing the child as the third
 * argument instead is a TYPE error, because React's `createElement` overload
 * requires every prop of P — `children` included — in the props object.
 *
 * `importOriginal` resolves both and keeps the thing actually under test
 * REAL: only `useRegistrationFormHost` is replaced, so
 * `admissionListIsWritable` and the two base functions still run their own
 * code against the host these tests name.
 */
vi.mock("@/modules/registration-form/host", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/modules/registration-form/host")>()

  return { ...actual, useRegistrationFormHost: () => mocks.host.current }
})

vi.mock("@/modules/registration-form/hooks/use-registration-form", () => ({
  usePublishVersion: () => ({ mutate: () => {}, isPending: false }),
  useRestoreLockedField: () => ({ mutate: () => {}, isPending: false }),
}))

import { PublishTab } from "@/modules/registration-form/components/PublishTab"
import {
  BUTTON_CODE_HEADING,
  COPY_CODE_LABEL,
  COPY_LABEL,
  LIVE_LINK_PENDING,
  VERSIONS_HEADING,
  embedSnippet,
  linkHeading,
} from "@/modules/registration-form/components/publish-tab"
import {
  REGISTRY_HOST,
  consoleHost,
  type RegistrationFormHost,
} from "@/modules/registration-form/host"
import type {
  RegistrationChecklist,
  RegistrationDraft,
  RegistrationVersionsRead,
} from "@/modules/registration-form/types"

const DRAFT = {
  short: "KASU",
  brand: { color: "#1C6BE8" },
  settings: { session: "2026/2027" },
  steps: [],
} as unknown as RegistrationDraft

const CHECKLIST = {
  blocks: [],
  warns: [],
  informs: [],
  canPublish: true,
} as unknown as RegistrationChecklist

const VERSIONS = {
  rows: [],
  liveVersion: 0,
  publicUrl: "https://kasu.qhub.qverselearning.org/register",
  total: 0,
  limit: 5,
} as unknown as RegistrationVersionsRead

function tab(
  host: RegistrationFormHost,
  versions = VERSIONS,
  over: {
    checklist?: RegistrationChecklist
    admissionList?: { students: number | null; mayRead: boolean }
  } = {}
) {
  mocks.host.current = host

  return renderToStaticMarkup(
    createElement(PublishTab, {
      draft: DRAFT,
      checklist: over.checklist ?? CHECKLIST,
      versions,
      mayWrite: true,
      ...(over.admissionList === undefined
        ? {}
        : { admissionList: over.admissionList }),
    })
  )
}

/** The markup with the entities React writes turned back into characters. */
function text(markup: string): string {
  return markup
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
}

describe("B143 §6 · what the console shows less of", () => {
  /**
   * THE EMBED SNIPPET GOES. §6: "Handing a school HTML for its own website is
   * the registry's job. The console's website is published from Website
   * (B137), whose Apply now button already links to the form."
   *
   * ALL THREE PIECES, because the heading, the code block and the copy button
   * are separate elements and removing one of them would leave the tab
   * offering to copy nothing, or a block of HTML under no heading.
   */
  it("draws the snippet, its heading and its copy button only on the registry", () => {
    const registry = text(tab(REGISTRY_HOST))

    expect(registry).toContain(BUTTON_CODE_HEADING)
    expect(registry).toContain(COPY_CODE_LABEL)
    expect(registry).toContain("<a href=")

    const onConsole = text(tab(consoleHost(7)))

    expect(onConsole).not.toContain(BUTTON_CODE_HEADING)
    expect(onConsole).not.toContain(COPY_CODE_LABEL)
  })

  /**
   * AND NOT A SINGLE CHARACTER OF THE SNIPPET ITSELF — the discriminating
   * assertion, because the test above would pass against a console render that
   * still printed the HTML with its heading hidden.
   *
   * Built from the same helper the component uses, so the two cannot drift.
   */
  it("prints no part of the snippet's HTML on the console", () => {
    const expected = embedSnippet(
      VERSIONS.publicUrl as string,
      "#1C6BE8",
      "2026/2027"
    )

    expect(text(tab(REGISTRY_HOST))).toContain(expected)
    expect(text(tab(consoleHost(7)))).not.toContain(expected)

    /*
     * AND A FRAGMENT OF IT, so a console render that printed the snippet with
     * a changed colour or session would still redden.
     *
     * NOT `style="background:` — that was the first attempt and it matched the
     * TAB's OWN inline styles (`background:var(--card)`), so the assertion
     * failed against correct markup. The guard has to name something only the
     * snippet has: its call to action.
     */
    expect(text(tab(consoleHost(7)))).not.toContain("Register for")
    expect(text(tab(REGISTRY_HOST))).toContain("Register for 2026/2027")
  })

  /**
   * THE NOTE UNDER THE ADDRESS GOES TOO. §6 names it by the canvas's strings
   * — "Shows v{N}" / "Shows 'not open yet' until you publish" — with the
   * reason "The address line already says it."
   *
   * WHAT SHIPS IN THAT SLOT IS B111 §6's REPLACEMENT, `LIVE_LINK_PENDING`,
   * which stood in for the canvas's anchor and note "because a dead link is
   * worse than none". §6 removes the slot, and its reason carries over.
   */
  it("drops the live-link note on the console and keeps it on the registry", () => {
    expect(text(tab(REGISTRY_HOST))).toContain(LIVE_LINK_PENDING)
    expect(text(tab(consoleHost(7)))).not.toContain(LIVE_LINK_PENDING)
  })
})

describe("B143 §6 · what the console keeps", () => {
  /**
   * THE ADDRESS AND ITS COPY-LINK BUTTON ARE KEPT, EXPLICITLY: "An operator
   * sends the link during onboarding (test registration, B141 §2.3)."
   *
   * This is the pair §6 is most at risk of losing by accident — the snippet's
   * copy button and the link's copy button are the same control twice on one
   * card, and a gate drawn one element too wide takes both.
   */
  it("keeps the public address and the copy-link button", () => {
    const onConsole = text(tab(consoleHost(7)))

    expect(onConsole).toContain(linkHeading("KASU"))
    expect(onConsole).toContain("kasu.qhub.qverselearning.org/register")
    expect(onConsole).toContain(COPY_LABEL)
  })

  /** "Kept, read-only: the Versions list." */
  it("keeps the Versions card", () => {
    expect(text(tab(consoleHost(7)))).toContain(VERSIONS_HEADING)
  })

  /**
   * "Not in v1: Copy to draft (deferred ✓ existing)" — and it is absent on
   * BOTH hosts, which is the shipped state the ruling is confirming rather
   * than a console removal.
   */
  it("offers Copy to draft on neither host", () => {
    for (const host of [REGISTRY_HOST, consoleHost(7)]) {
      expect(text(tab(host))).not.toContain("Copy to draft")
    }
  })

  /**
   * THE LIVE-LINK NOTE'S OTHER GATE SURVIVES. B113 §7 hides it once a version
   * is published — it shipped ungated and printed "The live link works once
   * the form is published." under a working address. §6's host gate is a
   * SECOND condition on the same element, so this asserts the first one still
   * fires, on the host that still draws it.
   */
  it("still hides the note on the registry once a version is live", () => {
    const published = {
      ...VERSIONS,
      rows: [{ version: 1, live: true, publishedAt: "2026-09-11T09:00:00Z" }],
    } as unknown as RegistrationVersionsRead

    expect(text(tab(REGISTRY_HOST, published))).not.toContain(LIVE_LINK_PENDING)
  })
})

/**
 * B144 §E1 — the go-live strip.
 *
 *   "one card at the top of the tab, headed 'Go-live'. Two rows, each
 *    '{label} · {mark} · {detail}' with ✓, ✕ or — (none-ink)."
 *
 * THE CANVAS GATES IT ON `glStripOn` AND CALLS IT "console-only", which is
 * why the host is the first thing each of these asserts: the registry host is
 * the school looking at its own form, and a readiness summary of itself is
 * not a thing it needs.
 *
 * `go-live-strip.test.ts` pins every row's words. This pins that the card is
 * drawn, where, and for whom — which a composer test cannot say.
 */
describe("B144 §E1 — the console's go-live strip", () => {
  const LIVE = {
    ...VERSIONS,
    liveVersion: 4,
  } as unknown as RegistrationVersionsRead

  it("draws the card on the console, headed as the canvas heads it", () => {
    const onConsole = text(
      tab(consoleHost(7), LIVE, {
        admissionList: { students: 412, mayRead: true },
      })
    )

    expect(onConsole).toContain("GO-LIVE")
    expect(onConsole).toContain("Registration form")
    expect(onConsole).toContain("published v4")
    expect(onConsole).toContain("Admission list")
    expect(onConsole).toContain("412 students")
  })

  it("draws no strip for the registry", () => {
    const onRegistry = text(
      tab(REGISTRY_HOST, LIVE, {
        admissionList: { students: 412, mayRead: true },
      })
    )

    expect(onRegistry).not.toContain("GO-LIVE")
    expect(onRegistry).not.toContain("412 students")
  })

  /**
   * AT THE TOP OF THE TAB, which §E1 says and nothing else would catch: the
   * card is a sibling of the link card, so its position is a line's place in
   * a fragment.
   */
  it("puts the card above the link card", () => {
    const onConsole = text(
      tab(consoleHost(7), LIVE, {
        admissionList: { students: 1, mayRead: true },
      })
    )

    expect(onConsole.indexOf("GO-LIVE")).toBeGreaterThan(-1)
    expect(onConsole.indexOf("GO-LIVE")).toBeLessThan(onConsole.indexOf("KASU"))
  })

  /**
   * THE UNPUBLISHED ROW CARRIES THE SIGNPOST'S OWN COUNT — §E1: "the same
   * function as the signpost, on purpose."
   */
  it("counts the blocks when the form is not published", () => {
    const onConsole = text(
      tab(consoleHost(7), VERSIONS, {
        checklist: {
          blocks: [{ code: "A" }, { code: "B" }],
          warns: [],
          informs: [],
          canPublish: false,
        } as unknown as RegistrationChecklist,
        admissionList: { students: 0, mayRead: true },
      })
    )

    expect(onConsole).toContain("2 things to fix before publishing")
    expect(onConsole).toContain("not uploaded")
  })

  /**
   * AND NAMES THE GRANT RATHER THAN DRAWING A ZERO — B143 §5's reasoning for
   * the tab, applied to the strip: "Neither an empty list nor a zero."
   */
  it("names the grant when the operator cannot read the list", () => {
    const onConsole = text(
      tab(consoleHost(7), LIVE, {
        admissionList: { students: null, mayRead: false },
      })
    )

    /* `text()` has already turned React's `&amp;` back into an ampersand. */
    expect(onConsole).toContain("needs Fees & contracts · view")
    expect(onConsole).not.toContain("not uploaded")
  })
})
