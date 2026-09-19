import { existsSync, readdirSync, readFileSync } from "node:fs"
import { extname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import {
  getRedirectStatusCodeFromError,
  getURLFromRedirectError,
} from "next/dist/client/components/redirect"
import { isRedirectError } from "next/dist/client/components/redirect-error"
import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

// The platform host is read when the proxy module loads, so it is pinned first.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_PLATFORM_HOST = "platform.test"
})

import TenantRootPage from "@/app/(root)/page"
import proxy from "@/proxy"

const on = (host: string, path: string) =>
  proxy(
    new NextRequest(`http://${host}${path}`, {
      headers: { "x-forwarded-host": host },
    })
  )

/** Where a server page sends the request, or null if it renders instead. */
function redirectOf(render: () => unknown) {
  try {
    render()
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

describe("GET / on a tenant host", () => {
  it("passes through the proxy to the root page", () => {
    const response = on("unilag.qhub.test", "/")

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-rewrite")).toBeNull()
  })

  it("redirects to the students' sign-in at /learn", () => {
    expect(redirectOf(() => TenantRootPage())).toEqual({
      url: "/learn",
      status: 307,
    })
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

  it("sends the Apply controls at the application form that ships", () => {
    // Repointed, not merely emptied: two in NavBar (desktop and mobile) and
    // one in InfoBar, all at the live route on the same surface.
    const form = "/admission-application-form"

    expect(
      linkTargets(NAVBAR).filter((target) => target === form)
    ).toHaveLength(2)
    expect(
      linkTargets(INFOBAR).filter((target) => target === form)
    ).toHaveLength(1)

    expect(
      existsSync(join(SRC, "app", "(admission)", "(routes)", form.slice(1)))
    ).toBe(true)
  })
})
