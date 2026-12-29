import { existsSync, readdirSync, readFileSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import {
  getRedirectStatusCodeFromError,
  getURLFromRedirectError,
} from "next/dist/client/components/redirect"
import { isRedirectError } from "next/dist/client/components/redirect-error"
import { NextRequest } from "next/server"
import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ADMISSION_HUB_PATH } from "@/config/nav.config"
import type { TenantBranding } from "@/lib/tenant/types"
import { OFFLINE_WITHHELD } from "@/modules/public-site/drawn"
import type { PublicSite, PublicSiteSection } from "@/modules/public-site/types"

// The platform host is read when the proxy module loads, so it is pinned first.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_PLATFORM_HOST = "platform.test"
})

/**
 * THE TWO READS THE PAGE COMPOSES, both host-resolved and both of which call
 * `headers()` — which throws outside a request. Mocked at the module, so the
 * real ones are never loaded and `next/headers` never runs.
 */
const site = vi.fn<() => Promise<PublicSite | null>>()
const branding = vi.fn<() => Promise<TenantBranding | null>>()

vi.mock("@/modules/public-site/services/public-site.server", () => ({
  getPublicSite: () => site(),
}))

vi.mock("@/lib/tenant/branding.server", () => ({
  getTenantBranding: () => branding(),
}))

import TenantRootPage, { generateMetadata } from "@/app/(root)/page"
import proxy from "@/proxy"

const on = (host: string, path: string) =>
  proxy(
    new NextRequest(`http://${host}${path}`, {
      headers: { "x-forwarded-host": host },
    })
  )

/** Where a server page sends the request, or null if it renders instead. */
async function redirectOf(render: () => unknown) {
  try {
    await render()
  } catch (error) {
    if (isRedirectError(error)) {
      return {
        url: getURLFromRedirectError(error),
        status: getRedirectStatusCodeFromError(error),
      }
    }

    throw error
  }

  return null
}

/** The school this fixture publishes as, named once. */
const SCHOOL = "Kaduna State University"
const SHORT = "KASU"

const BRANDING = {
  name: SCHOOL,
  slug: "kasu",
  logoUrl: null,
  supportEmail: null,
  supportPhone: null,
  shortName: SHORT,
} as TenantBranding

const published = (sections: ReadonlyArray<PublicSiteSection>): PublicSite => ({
  live: true,
  version: 4,
  publishedAt: "2026-10-27T09:00:00+01:00",
  template: "campus",
  theme: "harmattan",
  logoPath: null,
  logoUrl: null,
  contact: { phone: "+234 800 000 0000", email: "hello@kasu.example" },
  socials: {},
  sections,
})

/** The not-live body, as `PublicSiteController::NOT_LIVE` sends it. */
const unpublished: PublicSite = {
  live: false,
  message: "This website isn't live yet.",
}

const html = async (): Promise<string> =>
  renderToStaticMarkup((await TenantRootPage()) as ReactElement)

beforeEach(() => {
  site.mockReset()
  branding.mockReset()
  branding.mockResolvedValue(BRANDING)
})

describe("GET / on a tenant host", () => {
  it("passes through the proxy to the root page", () => {
    const response = on("unilag.qhub.test", "/")

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-rewrite")).toBeNull()
  })

  it("redirects to the students' sign-in when nothing is published", async () => {
    site.mockResolvedValue(unpublished)

    expect(await redirectOf(() => TenantRootPage())).toEqual({
      url: "/learn",
      status: 307,
    })
  })

  it("redirects the same way when the site cannot be read at all", async () => {
    // An unrecognised host, an unreachable API or an unparseable body. None of
    // them is a statement about the school and none of them has a drawing.
    site.mockResolvedValue(null)

    expect(await redirectOf(() => TenantRootPage())).toEqual({
      url: "/learn",
      status: 307,
    })
  })

  it("never draws the canvas's offline card for the not-live case", async () => {
    /*
     * canvas:24-26 draws one, and it carries NO LINKS. Every school on the
     * platform is unpublished today and this root is how their students reach
     * sign-in, so the card is withheld rather than lifted — and the redirect
     * above is the whole of the not-live behaviour. This asserts the card did
     * not arrive by another route: the page must not render anything at all.
     */
    site.mockResolvedValue(unpublished)

    await expect(TenantRootPage()).rejects.toSatisfy(isRedirectError)
    expect(OFFLINE_WITHHELD).toBe(
      "This website isn't live yet. Check back soon."
    )
  })

  it("renders the published site, in the server's order", async () => {
    site.mockResolvedValue(
      published([
        { type: "header", data: { nav: [{ l: "Admissions" }] } },
        { type: "hero", data: { title: "Welcome to the 2026 session" } },
        { type: "footer", data: { about: "A state university in Kaduna." } },
      ])
    )

    const markup = await html()

    expect(markup).toContain("Welcome to the 2026 session")
    expect(markup).toContain("A state university in Kaduna.")
    // The two links SitePage::ALWAYS_ON exists for, at the routes that ship.
    expect(markup).toContain('href="/register"')
    expect(markup).toContain('href="/learn"')
    // And the second read's own contribution — this payload has no name on it.
    expect(markup).toContain(SCHOOL)
    expect(markup).toContain(SHORT)
  })

  it("still draws the page when the branding read fails", async () => {
    /*
     * The site was read; only the name was not. The sections that draw it
     * collapse rather than the page failing — and nothing is substituted for
     * the school's identity (`identity.ts` says why).
     */
    site.mockResolvedValue(
      published([{ type: "footer", data: { about: "Still here." } }])
    )
    branding.mockResolvedValue(null)

    const markup = await html()

    expect(markup).toContain("Still here.")
    expect(markup).toContain("© 2026")
    expect(markup).not.toContain(SCHOOL)
  })
})

describe("the page's own metadata", () => {
  it("is the school's name and nothing else", async () => {
    // No description, no OG block: the canvas carries no metadata at all, so
    // anything beyond the name would be copy authored here.
    expect(await generateMetadata()).toEqual({ title: SCHOOL })
  })

  it("falls back to the root layout's title when there is no name", async () => {
    branding.mockResolvedValue(null)

    expect(await generateMetadata()).toEqual({})
  })
})

describe("GET / on the platform host", () => {
  it("still goes to the console, never reaching the tenant root", () => {
    const response = on("platform.test", "/")
    const location = new URL(response.headers.get("location") ?? "")

    expect(response.status).toBe(307)
    expect(location.pathname).toBe("/platform")
  })
})

describe("the template university site", () => {
  const SRC = fileURLToPath(new URL("../../", import.meta.url))
  const SELF = fileURLToPath(import.meta.url)
  const TEXT = new Set([".ts", ".tsx", ".js", ".jsx", ".json", ".css", ".md"])

  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return sourceFiles(path)
      return TEXT.has(extname(entry.name)) && path !== SELF ? [path] : []
    })

  it("has no page left to serve on a tenant host", () => {
    const routes = ["about", "academics", "admissions", "contact", "research"]

    const served = routes.filter((route) =>
      existsSync(join(SRC, "app", "(root)", route))
    )

    expect(served).toEqual([])

    // The homepage's own components went with the homepage: the legacy
    // sections, the banner, the feature grid and the slider they sat in.
    expect(existsSync(join(SRC, "app", "(root)", "components"))).toBe(false)
    expect(existsSync(join(SRC, "components", "slider"))).toBe(false)
  })

  it("leaves no ranking, staff or testimonial claim anywhere in src", () => {
    const claims = [
      // Rankings and milestones
      "QS World University",
      "Times Higher Education",
      "Ranked among top 10",
      // Named leadership and their bios
      "Fellow of the Nigerian Academy of Science",
      "internationally recognised molecular biologist",
      "celebrated scholar of African literature",
      // Student and alumni testimonials
      "Registering courses used to mean queuing half the day",
      "Chidera leads engineering at a Lagos fintech",
    ]
    const files = sourceFiles(SRC)

    expect(files.length).toBeGreaterThan(100)

    const offenders = files
      .filter((file) => {
        const text = readFileSync(file, "utf8")
        return claims.some((claim) => text.includes(claim))
      })
      .map((file) => relative(SRC, file))

    expect(offenders).toEqual([])
  })

  // NavBar and InfoBar stay, and the (admission) layout renders both above the
  // shipped application routes — so they are where a link can still send a
  // reader at a page this slice removed.
  const NAVBAR = "components/navigation/NavBar.tsx"
  const INFOBAR = "components/navigation/InfoBar.tsx"

  /** Every "/…" string literal in a file: its link targets, and little else. */
  const linkTargets = (file: string): string[] =>
    (readFileSync(join(SRC, file), "utf8").match(/"\/[^"]*"/g) ?? []).map(
      (quoted) => quoted.slice(1, -1)
    )

  it("leaves no navigation link pointing at a route it deleted", () => {
    const deleted = [
      "/about",
      "/academics",
      "/admissions",
      "/contact",
      "/research",
    ]

    const dangling = [NAVBAR, INFOBAR].flatMap((file) =>
      linkTargets(file)
        .filter((target) => deleted.includes(target))
        .map((target) => `${file} → ${target}`)
    )

    expect(dangling).toEqual([])
  })

  /*
   * THE THREE PUBLIC APPLY CONTROLS SEND A READER AT THE HUB — B209 §5
   * stage 5. Two in NavBar (desktop and mobile) and one in InfoBar.
   *
   * ⚠ THEY NO LONGER HOLD A PATH LITERAL, so `linkTargets` cannot see them:
   * all three take `ADMISSION_HUB_PATH` from `nav.config`. That is the point
   * of the constant — the reasoning lives in one docblock instead of three —
   * and it is why this case counts the identifier and checks the literals are
   * GONE, rather than counting a string.
   */
  const HUB_REF = "ADMISSION_HUB_PATH"

  /** How many times a file names the hub constant as a link target. */
  const hubRefs = (file: string): number =>
    (
      readFileSync(join(SRC, file), "utf8").match(
        new RegExp(`href=\\{[^}]*\\b${HUB_REF}\\b`, "g")
      ) ?? []
    ).length

  it("sends the Apply controls at the hub, not at either application form", () => {
    /*
     * REPOINTED, NOT MERELY EMPTIED. A control that lost its href would also
     * stop naming a form, so the count is asserted before the absence.
     */
    expect(hubRefs(NAVBAR)).toBe(2)
    expect(hubRefs(INFOBAR)).toBe(1)

    /* And neither bar names either form any more. */
    const forms = ["/admission-application-form", "/admission/apply"]

    expect(
      [NAVBAR, INFOBAR].flatMap((file) =>
        linkTargets(file)
          .filter((target) => forms.includes(target))
          .map((target) => `${file} → ${target}`)
      )
    ).toEqual([])
  })

  it("sends them at a route that exists", () => {
    /*
     * THE CALIBRATION. `/process-admission` is one flat segment because
     * `(admission)` and `(routes)` are both parenthesised route groups — the
     * trap `nav.config.ts:867-876` records being hit once before — so the
     * directory is looked for under both of them and not under an
     * `admission` segment.
     */
    expect(ADMISSION_HUB_PATH).toBe("/process-admission")

    expect(
      existsSync(
        join(SRC, "app", "(admission)", "(routes)", ADMISSION_HUB_PATH.slice(1))
      )
    ).toBe(true)
  })
})
