import { readFileSync, readdirSync } from "node:fs"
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
  /*
   * ADDED AFTER THIS GUARD MISSED A LIVE 404 ON EVERY STUDENT'S HOME PAGE.
   *
   * `studentScheduleApi` called `GET /calendar/events/my/upcoming` on every
   * load of the learn page. The route had been deleted with the Moodle
   * integration, so the "This week" card took a 404, rendered its failed
   * state and offered a Retry that fired another 404 — and this file could
   * not see it, because it read three services and that was not one of them.
   *
   * The fixture was wrong in the same direction: it still listed the dead
   * `calendar/events` family, so even a widened list would have passed. Both
   * halves are fixed together — see the header of apiRoutes.snapshot.txt.
   */
  "studentScheduleApi.ts",
  "../modules/timetable/services/timetable.service.ts",
  /*
   * ADDED AFTER THIS GUARD MISSED TWO MORE, for the same reason as the last
   * two: the file was not on the list. `audit.api.ts` lives under
   * app/(dashboard)/admin/(routes)/audit/services/, not here, so neither
   * `POST /audit/log` nor `GET /audit/export` was ever measured — and the API
   * registers neither. routes/api/audit.php is read-only by design: the
   * server writes its own trail through AuditService::log(), referenced from
   * 139 files, so a client-supplied audit row was never a thing it would
   * accept. Both calls had zero callers and were deleted rather than
   * repointed; this entry is what stops a third arriving.
   */
  "../app/(dashboard)/admin/(routes)/audit/services/audit.api.ts",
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

/**
 * Services that make NO apiClient call, on purpose.
 *
 * Asserted at exactly zero rather than skipped: this file's own
 * anti-false-green rule is that every listed service must account for itself,
 * so a service that is meant to be silent has to prove it is still silent. If
 * a call comes back here, that is either the route returning or a mistake, and
 * either way it should be looked at.
 *
 * `studentScheduleApi` answers its one method from memory because
 * `GET /calendar/events/my/upcoming` no longer exists; the reason is written
 * out at the method.
 */
/**
 * BEFORE ADDING A SERVICE HERE: check it does not pass its own `baseURL`.
 *
 * `examApi.ts` calls `/attempts`, `/attempts/{id}/steps` and friends, none of
 * which the Laravel route list contains — because it hands apiClient
 * `baseURL: resolveEngineBaseUrl()` and those routes belong to the Go exam
 * engine. Adding it to SERVICES would report four healthy calls as missing.
 * The snapshot fixture only describes qhub_backend_api; a call aimed anywhere
 * else is outside what this guard can judge.
 */
const CALLLESS: readonly string[] = ["studentScheduleApi.ts"]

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
  /apiClient\s*\.\s*(get|post|patch|delete)\s*(?:<[^(]*>)?\s*\(\s*(`[^`]*`|"[^"]*")/g

type Call = { service: string; verb: string; path: string }

/**
 * Every `const NAME = "literal"` in the file, so a shared prefix resolves
 * whatever it is called.
 *
 * This read only `BASE` before, which is why the list above could not simply
 * be widened: a service whose prefix is called anything else came out as
 * `{}/residents` and read as a miss. Resolving all of them is what makes
 * adding a service to SERVICES cheap.
 */
const prefixesIn = (source: string): Map<string, string> =>
  new Map(
    [...source.matchAll(/^const ([A-Z][A-Z0-9_]*) = "([^"]*)"$/gm)].map(
      (match) => [match[1], match[2]]
    )
  )

/**
 * Drop a query string, without cutting at a `?` inside `${...}`.
 *
 * `` `/results/gradebook${query === "" ? "" : `?${query}`}` `` cut at the
 * ternary's own `?` and reported a path that was never called.
 */
const withoutQuery = (routePath: string): string => {
  let depth = 0
  for (let i = 0; i < routePath.length; i += 1) {
    const char = routePath[i]
    if (char === "{") depth += 1
    else if (char === "}") depth -= 1
    else if (char === "?" && depth === 0) return routePath.slice(0, i)
  }
  return routePath
}

/**
 * The source with its comments removed, because A CALL WRITTEN IN PROSE IS
 * NOT A CALL.
 *
 * A sweep of this shape reported `/api/v1/configuration/feature-flags/{}` as
 * a live 404 in flag-store.ts. It is not one: the string sits inside a block
 * comment — a wiring sketch nobody uncommented — and the live feature-flag
 * read goes to `/portal-settings/features`, which exists. The cost of the
 * false positive is not the wasted look; it is that a guard which cries about
 * comments gets read as noise, and the real 404 on the next line of output
 * gets skipped along with it.
 *
 * Block comments go first, which takes every docblock `*` line with them.
 * What is left of `//` comments is dropped by line, and only where the `//`
 * opens the line, so a `https://` inside a string survives.
 */
const stripComments = (source: string): string =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n")

const callsIn = (service: string): Call[] => {
  const source = stripComments(read(service))
  const prefixes = prefixesIn(source)

  return [...source.matchAll(CALL)].map((match) => {
    const literal = match[2].slice(1, -1)
    let resolved = literal
    for (const [name, value] of prefixes) {
      resolved = resolved.split(`\${${name}}`).join(value)
    }
    return {
      service,
      verb: match[1].toUpperCase(),
      path: normalise(withoutQuery(resolved)),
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
      const found = ALL_CALLS.filter((call) => call.service === service).length

      if (CALLLESS.includes(service)) {
        expect(found).toBe(0)
        continue
      }

      expect(found).toBeGreaterThan(0)
    }
  })

  it("reach the wire only through apiClient's own verbs", () => {
    /*
     * `GET /audit/export` escaped this guard TWICE OVER: its file was not on
     * the list, and it was written
     * `apiClient.getAxiosInstance().get("/audit/export", …)` — which CALL
     * cannot see, because the path is handed to a local variable rather than
     * to apiClient. The raw instance still carries the default baseURL, so it
     * was every bit a live call.
     *
     * Rather than teach the regex to chase a variable across a function, this
     * fails closed: a service on this list may not take the instance out. The
     * blob downloads that legitimately need it (media.service.ts,
     * assessmentAuthoringApi.ts) are not on the list, and a service that
     * grows such a need has to come off it, with a reason, the way
     * KNOWN_MISSING carries one.
     */
    for (const service of SERVICES) {
      expect(
        stripComments(read(service)),
        `${service} reaches the wire through the raw axios instance, which this guard cannot measure`
      ).not.toContain("getAxiosInstance")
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

describe("the routes the Moodle withdrawal took with it", () => {
  /*
   * SERVICES above is a list somebody has to remember to extend, and the
   * 404 that prompted all this lived in a file nobody had added. So this
   * asserts over the WHOLE of src, independent of that list: the dead
   * `calendar/events` family must not be named anywhere, by anybody.
   *
   * `3b4a9a0a refactor: remove the Moodle integration` deleted
   * routes/api/calendar.php. Seven routes went, and six calls across
   * timetable.service.ts plus one in studentScheduleApi.ts kept calling them
   * for months: a student's "This week" card, two /student/timetable pages,
   * /admin/calendar and the visibility toggle.
   */
  const src = path.join(here, "..")

  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return sourceFiles(full)
      return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)
        ? [full]
        : []
    })

  const FILES = sourceFiles(src)

  it("walked the tree rather than finding nothing", () => {
    // Without this, a broken walk makes every assertion below vacuous.
    expect(FILES.length).toBeGreaterThan(300)
  })

  it("is named by no file in src", () => {
    /*
     * Matches the path as a call would write it, in either quote style, so
     * the prose in this file and in the two services that explain the
     * withdrawal does not trip it.
     */
    const CALLS_IT = /["`]\/calendar\/events/

    const offenders = FILES.filter((file) =>
      CALLS_IT.test(readFileSync(file, "utf8"))
    ).map((file) => path.relative(src, file))

    expect(offenders).toEqual([])
  })

  it("is absent from the route fixture too", () => {
    // The other half of the defect: the fixture blessed these as real.
    const blessed = read("apiRoutes.snapshot.txt")
      .split("\n")
      .filter((line) => !line.startsWith("#"))
      .filter((line) => / api\/v1\/calendar\//.test(line))

    expect(blessed).toEqual([])
  })
})
