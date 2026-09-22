import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Every call these three legacy services make must name a route the API has.
 *
 * About twenty-five calls behind the legacy `(dashboard)` app named routes
 * that do not exist, and the app is live on every institution host, so the
 * failure is a 404 in a real admin's face rather than a build error. Nothing
 * catches that on the way in: a path is a string, and a wrong string compiles.
 *
 * So this reads the source of each service, pulls out every path it hands to
 * apiClient, and checks the verb and the path against the route list the API
 * printed (apiRoutes.snapshot.txt). One exception is allowed, by name, with
 * the reason it is still there — see KNOWN_MISSING below.
 */

const SERVICES = [
  "academicStructureApi.ts",
  "admissionSetupApi.ts",
  "rolesApi.ts",
] as const

/**
 * Calls that still name a route the API does not have, and why.
 *
 * `/admissions/cycles*` is the whole of the Admissions Management screen —
 * listing, creating, editing, opening, closing and deleting an admission
 * cycle, plus its entry requirements. `/admin/academics/admissions` is a kept
 * page (lib/legacy/routeMap.ts), nothing drawn replaces it, and there is no
 * equivalent at any other path: routes/api/admission.php registers
 * applications and admissions with no notion of a cycle. Dropping these calls
 * would delete the screen rather than repair it, so they wait on the backend
 * endpoints instead, and are listed here so the debt stays visible.
 */
const KNOWN_MISSING = [
  "GET /admissions/cycles",
  "POST /admissions/cycles",
  "GET /admissions/cycles/{}",
  "PATCH /admissions/cycles/{}",
  "DELETE /admissions/cycles/{}",
  "PATCH /admissions/cycles/{}/status",
  "GET /admissions/cycles/{}/requirements",
  "POST /admissions/cycles/{}/requirements",
  "DELETE /admissions/cycles/requirements/{}",
]

const here = path.dirname(new URL(import.meta.url).pathname)

const read = (file: string) => readFileSync(path.join(here, file), "utf8")

/** `/auth/roles/{role}` and `` `/auth/roles/${id}` `` are the same route. */
const normalise = (routePath: string) =>
  routePath.replace(/\{[^}]*\}/g, "{}").replace(/\$\{[^}]*\}/g, "{}")

// ── What the API serves ─────────────────────

const ROUTES: ReadonlySet<string> = new Set(
  read("apiRoutes.snapshot.txt")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .flatMap((line) => {
      const [verbs, routePath] = line.split(" ")
      const withoutPrefix = routePath.replace(/^api\/v1/, "")
      return verbs
        .split("|")
        .map((verb) => `${verb} ${normalise(withoutPrefix)}`)
    })
)

// ── What the services call ──────────────────

/**
 * `apiClient.get<{ data: Thing[] }>("/path", AUTH)` and its template-literal
 * form. The generic is skipped greedily up to the last `>` before the call's
 * own paren, so a nested one (`ApiListResponse<Role>>`) does not cut it short.
 */
const CALL =
  /apiClient\.(get|post|patch|delete)\s*(?:<[^(]*>)?\s*\(\s*(`[^`]*`|"[^"]*")/g

type Call = { service: string; verb: string; path: string }

const callsIn = (service: string): Call[] => {
  const source = read(service)
  // Services that build their paths on a shared prefix declare it as BASE.
  const base = /^const BASE = "([^"]*)"$/m.exec(source)?.[1] ?? ""

  return [...source.matchAll(CALL)].map((match) => {
    const literal = match[2].slice(1, -1)
    const resolved = literal.replace(/\$\{BASE\}/g, base).replace(/\?.*$/, "") // a query string is not part of the route
    return {
      service,
      verb: match[1].toUpperCase(),
      path: normalise(resolved),
    }
  })
}

const ALL_CALLS = SERVICES.flatMap(callsIn)

describe("the route list this fixture was taken from", () => {
  it("parsed into routes rather than nothing", () => {
    expect(ROUTES.size).toBeGreaterThan(400)
    expect(ROUTES.has("GET /academic/units")).toBe(true)
  })
})

describe("legacy service calls", () => {
  it("found the calls rather than an empty match", () => {
    // The guard against a regex that quietly stops matching and passes.
    expect(ALL_CALLS.length).toBeGreaterThan(15)
    for (const service of SERVICES) {
      expect(
        ALL_CALLS.filter((call) => call.service === service).length
      ).toBeGreaterThan(0)
    }
  })

  it("name a route the API has, or a known gap", () => {
    const missing = ALL_CALLS.filter(
      (call) =>
        !ROUTES.has(`${call.verb} ${call.path}`) &&
        !KNOWN_MISSING.includes(`${call.verb} ${call.path}`)
    ).map((call) => `${call.service}: ${call.verb} ${call.path}`)

    expect(missing).toEqual([])
  })

  it("no longer names the prefix that was never built", () => {
    const structure = ALL_CALLS.filter((call) =>
      call.path.startsWith("/academic-structure")
    )

    expect(structure).toEqual([])
  })

  it("no longer names the four missing auth routes", () => {
    const gone = [
      "POST /auth/roles/{}/duplicate",
      "GET /auth/roles/{}/users",
      "GET /auth/permissions/{}",
      "DELETE /auth/permissions/{}",
    ]
    const still = ALL_CALLS.filter((call) =>
      gone.includes(`${call.verb} ${call.path}`)
    ).map((call) => `${call.verb} ${call.path}`)

    expect(still).toEqual([])
  })

  it("keeps the admission-cycle gap named rather than silent", () => {
    // If the backend ships them, this goes red and KNOWN_MISSING shrinks.
    const stillMissing = ALL_CALLS.filter(
      (call) => !ROUTES.has(`${call.verb} ${call.path}`)
    ).map((call) => `${call.verb} ${call.path}`)

    expect([...new Set(stillMissing)].sort()).toEqual([...KNOWN_MISSING].sort())
  })
})
