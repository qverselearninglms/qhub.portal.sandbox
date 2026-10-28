import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE DRAWER'S WEBSITE PANE — B132 §3's signpost.
 *
 * §3 asks for four things and forbids a fifth: title, one-line purpose,
 * "Open full screen ↗", the screen itself — and "not drawn empty". Production
 * cannot frame the builder (it is a console route, B137 §3:64), so the fourth
 * element is the three facts the purpose line promises, drawn through the
 * builder's own `SiteIdentity`.
 *
 * What is worth pinning is therefore: the link goes to THIS school, and the
 * pane says something in all three of its states — reading, refused, and read.
 * The last is the one §3's "not drawn empty" is about.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

/*
 * `@/lib/api-error` IS NOT MOCKED, and that is the point since B139 §6a: the
 * refusal below is chosen by reading the server's envelope, so a stub that
 * returned the fallback would make every fixture look like a read that merely
 * failed. The module is pure.
 */

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href }, children),
}))

let answer: { data: unknown; isError: boolean; error: unknown } = {
  data: undefined,
  isError: false,
  error: null,
}

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => answer,
}))

const site = (over: Record<string, unknown> = {}) => ({
  template: "campus",
  templates: ["campus"],
  theme: "savanna",
  themes: ["savanna"],
  logoPath: null,
  logoUrl: null,
  contact: { phone: null, email: null, address: null },
  socials: {},
  liveVersion: 3,
  status: "LIVE",
  draftSavedAt: null,
  sections: [],
  domain: {
    instant: { host: "kasu.qhub.qverselearning.org", enabled: true },
    custom: null,
    status: "none",
  },
  checklist: [],
  versions: [],
  ...over,
})

async function render(tenantId = 42): Promise<string> {
  const { WebsiteTab } = await import("./WebsiteTab")

  return renderToStaticMarkup(createElement(WebsiteTab, { tenantId }))
}

beforeEach(() => {
  answer = { data: undefined, isError: false, error: null }
})

describe("the signpost", () => {
  it("draws the title, the purpose and the link to this school", async () => {
    answer = { data: site(), isError: false, error: null }

    const html = await render(42)

    expect(html).toContain("Website")
    expect(html).toContain(
      "This school&#x27;s public site on Qverse — pages, branding, domain and publish state."
    )

    /*
     * THE SCHOOL'S OWN ID, not a bare route. A link to `/platform/websites`
     * with no parameter opens an empty typeahead and asks the operator to name
     * the institution whose drawer they are standing in.
     */
    expect(html).toContain('href="/platform/websites?tenant=42"')
    expect(html).toContain("Open full screen ↗")
  })

  /**
   * AND IT IS NOT DRAWN EMPTY, which §3 forbids in as many words.
   *
   * The three facts the purpose line promises: what the site is, its address,
   * and whether it is live. Each asserted as its own string rather than
   * through a "has some content" check, because an empty card is exactly what
   * passes that.
   */
  it("says what the site is, where it is and whether it is live", async () => {
    answer = { data: site(), isError: false, error: null }

    const html = await render()

    // The theme's drawn NAME, not its id: "savanna" would be a key on a
    // surface whose every other value is written the way a person says it.
    expect(html).toContain("Campus · Savanna theme")
    expect(html).toContain("kasu.qhub.qverselearning.org")
    expect(html).toContain("V3 LIVE")
  })

  it("draws the unpublished state as the builder does", async () => {
    answer = {
      data: site({ status: "DRAFT_NOT_LIVE", liveVersion: null }),
      isError: false,
      error: null,
    }

    expect(await render()).toContain("DRAFT · NOT LIVE")
  })

  it("names a school with no address rather than leaving the line blank", async () => {
    answer = {
      data: site({
        domain: {
          instant: { host: null, enabled: false },
          custom: null,
          status: "none",
        },
      }),
      isError: false,
      error: null,
    }

    expect(await render()).toContain("No address yet")
  })

  /**
   * A REFUSAL IS A REFUSAL, NOT A BLANK CARD.
   *
   * `sites.view` is a grant an operator may not hold, and the whole pane is
   * one read — so the state where that read is refused is a state this surface
   * will meet, and an empty card would send somebody looking for a broken page
   * instead of for a permission.
   */
  /*
   * B139 §6a's THREE READ STATES, which replaced the two this pane authored.
   * §6a names `sites.view` as one of its two grant labels, and this is the
   * pane that grant guards.
   */
  it("names the grant when the read is refused for want of one", async () => {
    answer = {
      data: undefined,
      isError: true,
      error: {
        status: 403,
        data: {
          error: { code: "MISSING_PERMISSION", permission: "sites.view" },
        },
      },
    }

    const html = await render()

    expect(html).toContain(
      "Your role can&#x27;t see this. Ask a platform owner for Websites · view."
    )
    // No retry on a refusal: asking again cannot grant a permission.
    expect(html).not.toContain("Try again")
    // The link stays: an operator who cannot read it here may still be sent
    // to the view that names the grant.
    expect(html).toContain('href="/platform/websites?tenant=42"')
  })

  it("offers a retry for a read that merely failed", async () => {
    answer = {
      data: undefined,
      isError: true,
      error: { status: 500, data: { message: "Server Error" } },
    }

    const html = await render()

    expect(html).toContain("This didn&#x27;t load. Try again.")
    expect(html).toContain("Try again")
  })

  it("says §6a's loading line before the answer arrives", async () => {
    expect(await render()).toContain("Loading…")
  })
})
