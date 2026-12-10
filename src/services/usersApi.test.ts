import { readFileSync } from "node:fs"
import path from "node:path"

import { QueryClient, QueryObserver } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * A lecturer's "My students" reads the scoped roll (README: "LECTURER (scoped
 * to own courses): … My students").
 *
 * The bound itself is the server's: GET /users/students answers a lecturer
 * with the students ENROLLED on the offerings they teach, decided from who is
 * asking (StudentController::taughtOfferings, LecturerStudentScopeTest). What
 * the portal owes it is not to draw anything else in its place — not the whole
 * roll an admin shell read earlier in the tab, not the last lecturer's roll —
 * which is the query client's cache, not the request.
 */

const { get, patch } = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, patch },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import {
  forgetStudentRolls,
  usersApi,
  usersKeys,
  usersQueryOptions,
} from "./usersApi"

const AUTH = { access_token: true }
const LIMIT = { limit: 100 }

/** What the portal sends for its roll, whichever shell is asking. */
const ROLL_REQUEST = [
  "/users/students",
  {
    ...AUTH,
    params: {
      search: undefined,
      status: undefined,
      programId: undefined,
      level: undefined,
      facultyName: undefined,
      departmentName: undefined,
      page: undefined,
      limit: 100,
    },
  },
] as const

const wireStudent = (
  id: number,
  first: string,
  last: string,
  matric: string
) => ({
  id,
  userId: 100 + id,
  matricNumber: matric,
  programId: 1,
  currentLevelId: 2,
  entryMode: "UTME",
  modeOfStudy: "FULL_TIME",
  admissionDate: "2023-10-01",
  graduationDate: null,
  status: "ACTIVE",
  currentCGPA: null,
  dateOfBirth: "2004-01-01",
  gender: "FEMALE",
  nationality: "Nigerian",
  stateOfOrigin: "Lagos",
  lgaOfOrigin: "Ikeja",
  permanentAddress: "—",
  contactAddress: "—",
  guardianName: "—",
  guardianPhone: "—",
  guardianEmail: null,
  passportPhoto: null,
  createdAt: "2023-10-01T00:00:00Z",
  updatedAt: "2023-10-01T00:00:00Z",
  user: {
    id: 100 + id,
    email: `${first.toLowerCase()}.${last.toLowerCase()}@students.test`,
    username: matric,
    firstName: first,
    middleName: null,
    lastName: last,
    phoneNumber: null,
    avatar: null,
    isActive: true,
    lastLoginAt: null,
  },
})

// Enrolled on an offering the signed-in lecturer teaches.
const TAUGHT = wireStudent(1, "Adaeze", "Okonkwo", "CSC/2023/0011")
// On the roll, and on nothing that lecturer teaches.
const ELSEWHERE = wireStudent(2, "Babatunde", "Fashola", "MTH/2023/0477")
// Another lecturer's student, on nothing the next lecturer teaches.
const OTHER_LECTURERS = wireStudent(3, "Chiamaka", "Nwosu", "PHY/2023/0102")

const page = (students: ReturnType<typeof wireStudent>[]) => ({
  data: students,
  meta: { total: students.length, page: 1, limit: 100 },
})

const leaks = (roll: unknown, student: ReturnType<typeof wireStudent>) => {
  const json = JSON.stringify(roll)
  return [
    student.user.firstName,
    student.user.lastName,
    student.user.email,
    student.matricNumber,
  ].filter((value) => json.includes(value))
}

/** The portal's own client defaults (Providers.tsx): fresh for two minutes. */
const portalClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime: 1000 * 60 * 2, retry: false },
    },
  })

describe("the roll each portal session reads", () => {
  beforeEach(() => get.mockReset())

  it("a lecturer session calls the scoped read, under its own cache entry", async () => {
    get.mockResolvedValue(page([TAUGHT]))
    const options = usersQueryOptions.students.roll(false, LIMIT)

    expect(options.queryKey).toEqual(["users", "students", "mine", LIMIT])
    expect(options.queryKey).not.toEqual(usersKeys.students.list(LIMIT))

    await portalClient().fetchQuery(options)

    // The same list, the same parameters: the server decides the bound from
    // who is asking, so nothing in the query narrows or widens it.
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith(...ROLL_REQUEST)
  })

  it("an admin session calls the full roll, under the list entry", async () => {
    get.mockResolvedValue(page([TAUGHT, ELSEWHERE]))
    const options = usersQueryOptions.students.roll(true, LIMIT)

    expect(options.queryKey).toEqual(usersKeys.students.list(LIMIT))

    const roll = await portalClient().fetchQuery(options)

    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith(...ROLL_REQUEST)
    expect(roll.total).toBe(2)
  })

  it("a lecturer after an admin shell in the same tab never draws the whole roll", async () => {
    const qc = portalClient()
    get
      .mockResolvedValueOnce(page([TAUGHT, ELSEWHERE]))
      .mockResolvedValueOnce(page([TAUGHT]))

    await qc.fetchQuery(usersQueryOptions.students.roll(true, LIMIT))
    const mine = await qc.fetchQuery(
      usersQueryOptions.students.roll(false, LIMIT)
    )

    // Asked the server, although the whole roll was still fresh in the cache.
    expect(get).toHaveBeenCalledTimes(2)
    expect(leaks(mine, TAUGHT)).toHaveLength(4)
    expect(leaks(mine, ELSEWHERE)).toEqual([])
  })
})

describe("signing out", () => {
  beforeEach(() => get.mockReset())

  it("forgets every roll the tab holds", async () => {
    const qc = portalClient()
    get
      .mockResolvedValueOnce(page([TAUGHT, ELSEWHERE]))
      .mockResolvedValueOnce(page([TAUGHT]))
    await qc.fetchQuery(usersQueryOptions.students.roll(true, LIMIT))
    await qc.fetchQuery(usersQueryOptions.students.roll(false, LIMIT))

    forgetStudentRolls(qc)

    expect(qc.getQueryData(usersKeys.students.list(LIMIT))).toBeUndefined()
    expect(qc.getQueryData(usersKeys.students.mine(LIMIT))).toBeUndefined()
  })

  it("so the next lecturer on the tab is not drawn the last one's students", async () => {
    const qc = portalClient()
    get
      .mockResolvedValueOnce(page([OTHER_LECTURERS]))
      .mockResolvedValueOnce(page([TAUGHT]))
    await qc.fetchQuery(usersQueryOptions.students.roll(false, LIMIT))

    forgetStudentRolls(qc)
    const next = await qc.fetchQuery(
      usersQueryOptions.students.roll(false, LIMIT)
    )

    expect(get).toHaveBeenCalledTimes(2)
    expect(leaks(next, TAUGHT)).toHaveLength(4)
    expect(leaks(next, OTHER_LECTURERS)).toEqual([])
  })
})

/**
 * Emptying the cache is only half of it. `clear()` removes the queries; it
 * does not stop the observers that are still asking for them, and query-core
 * re-creates a removed query for any observer that is still enabled on the
 * render that follows. So a read whose gate sign-out does not close asks the
 * server again — and the tab still holds the bearer, so it is answered, and
 * the next person on the tab is drawn the last one's thread.
 *
 * This is why every read on the page is gated on the role and not only on its
 * own state; the source guard below holds the page to it.
 */
describe("emptying the cache under a read that is still enabled", () => {
  const TICKET = ["support", "ticket", 1] as const

  const observe = (
    qc: QueryClient,
    queryFn: () => Promise<string>,
    enabled: boolean
  ) => {
    const observer = new QueryObserver(qc, {
      queryKey: TICKET,
      queryFn,
      enabled,
      retry: false,
    })
    return { observer, unsubscribe: observer.subscribe(() => {}) }
  }

  it("asks the server again for one sign-out left open", async () => {
    const qc = portalClient()
    const queryFn = vi.fn().mockResolvedValue("the last person's thread")
    const { observer, unsubscribe } = observe(qc, queryFn, true)
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1))

    qc.clear()
    // The render that follows sign-out, with this one's gate still open.
    observer.setOptions({
      queryKey: TICKET,
      queryFn,
      enabled: true,
      retry: false,
    })

    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2))
    unsubscribe()
  })

  it("and holds nothing for one whose gate closed with the session", async () => {
    const qc = portalClient()
    const queryFn = vi.fn().mockResolvedValue("the last person's thread")
    const { observer, unsubscribe } = observe(qc, queryFn, true)
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1))

    qc.clear()
    // The same render, for a read gated on `role !== null`.
    observer.setOptions({
      queryKey: TICKET,
      queryFn,
      enabled: false,
      retry: false,
    })

    expect(observer.getCurrentResult().data).toBeUndefined()
    expect(queryFn).toHaveBeenCalledTimes(1)
    unsubscribe()
  })
})

/**
 * No JSX runner here (vitest.config.ts), so nothing renders the page; this
 * guards that the page still reads its roll through students.roll and still
 * forgets it on sign-out — the half of the behaviour the functions above do
 * not own.
 *
 * Sign-out empties the whole cache rather than the rolls alone: the gradebook,
 * the messages, the marking queue, the authored assessments, the discussions
 * and the support tickets are as much this person's as their roll is, and they
 * shared the same two-minute window on the tab.
 */
describe("the portal page's wiring", () => {
  const code = readFileSync(
    path.resolve(process.cwd(), "src/app/(portal)/portal/page.tsx"),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("reads the roll the session's shell is owed", () => {
    // The filters travel with it (W3-P-3): the roll pages and filters on the
    // server, so what used to be a fixed first hundred is now whichever page
    // and filters the table is asking for. `roll`, never `list`, is still what
    // keeps a lecturer off the cache entry an admin shell filled.
    expect(code).toContain(
      "...usersQueryOptions.students.roll(admin, rollFilters(rollView)),"
    )
    expect(code).not.toMatch(/usersQueryOptions\.students\.list\(/)
  })

  /**
   * The teardown a session ending runs — `endPortalSession`, which is no longer
   * the body of the onSignOut prop.
   *
   * The session-timeout ruling (bundle 46 §71) gives the portal two more ways
   * to end a session: 60 minutes idle and a 12-hour cap from sign-in. All three
   * run this one function, so the reads and the state this describe block is
   * about are forgotten whichever way the session went — which is the reason it
   * was lifted out of the prop, and why every assertion below reads it here.
   */
  const teardown = (() => {
    // Memoised since the onUnauthorized hook came to depend on its identity:
    // as a plain arrow the effect re-registered the hook every render, and a
    // refusal arriving in that gap reached nothing. The BODY below is what
    // these cases are about, and it did not change with the wrapper.
    const start = code.indexOf("const endPortalSession = useCallback(() => {")

    return start === -1
      ? ""
      : code.slice(start, code.indexOf("\n  }, [", start))
  })()

  it("runs one teardown for a sign-out and for an expiry alike", () => {
    expect(teardown).not.toBe("")
    expect(code).toMatch(/onSignOut=\{\(\) => \{[\s\S]*?endPortalSession\(\)/)
    expect(code).toMatch(/onEnd: endPortalSession,/)
  })

  it("forgets the roll when the person signs out", () => {
    expect(teardown).toMatch(/qc\.clear\(\)|forgetStudentRolls\(qc\)/)
  })

  it("forgets the rest of the person's portal with it", () => {
    expect(teardown).toContain("qc.clear()")
  })

  it("closes the opened ticket with the session that opened it", () => {
    const handler = teardown

    // Otherwise the support read is still enabled on the next render and asks
    // for that thread again, into the cache sign-out just emptied.
    expect(handler).toContain("setOpenTicket(null)")
  })

  it("gates every read on the page on there being a session", () => {
    // Brace-matched, so a gate further down the options object than a fixed
    // window still counts, and a read with no `enabled` at all is caught.
    const blocks: string[] = []
    for (let at = code.indexOf("useQuery("); at !== -1; ) {
      let depth = 0
      let i = code.indexOf("{", at)
      const from = i
      for (; i < code.length; i++) {
        if (code[i] === "{") depth++
        else if (code[i] === "}" && --depth === 0) break
      }
      blocks.push(code.slice(from, i + 1))
      at = code.indexOf("useQuery(", i)
    }

    // Not a vacuous pass: every `useQuery(` in the file was matched.
    expect(blocks).toHaveLength(code.split("useQuery(").length - 1)
    expect(blocks.length).toBeGreaterThan(0)

    for (const block of blocks) {
      expect(block).toMatch(/enabled:\s*role !== null/)
    }
  })
})

/**
 * One student, read one at a time.
 *
 * The roll is a list read and unwraps its own body (`res.data`, `res.meta`).
 * A single student does not come back the same way, and the difference is the
 * whole of this block: `GET /users/students/{id}` and its PATCH both end in
 * BaseUserController::resourceResponse —
 * `response()->json(['data' => $resource->resolve()])` — which the API's own
 * LecturerStudentScopeTest pins as `data.matricNumber`. The portal's client
 * hands back the raw body (ApiClient.request ends `return response.data`, and
 * the response interceptor returns the response untouched), so nothing
 * unwraps the envelope unless the caller does.
 *
 * Read the wrapper as if it were the student and `mapStudent` maps `{data}` —
 * every field lands `undefined`, silently, and the call still RESOLVES, so a
 * caller watching `isError` is told it worked.
 *
 * `/auth/me` is the exception that makes the pair worth pinning: it is built
 * by hand in AuthController::me, flat, `student` at the top level.
 */
describe("a single student read against the envelope the server sends", () => {
  beforeEach(() => {
    get.mockReset()
    patch.mockReset()
  })

  const ONE = wireStudent(7, "Ngozi", "Eze", "CSC/2021/0007")

  it("getStudentById reads the student out of `data`", async () => {
    get.mockResolvedValue({ data: ONE })

    const result = await usersApi.getStudentById(7)

    expect(get).toHaveBeenCalledWith("/users/students/7", AUTH)
    expect(result.data.id).toBe(7)
    expect(result.data.matric_number).toBe("CSC/2021/0007")
    expect(result.data.status).toBe("ACTIVE")
  })

  it("getMyStudent takes the id from flat /auth/me and the record from `data`", async () => {
    get
      .mockResolvedValueOnce({ id: 107, email: "n@x.test", student: { id: 7 } })
      .mockResolvedValueOnce({ data: ONE })

    const result = await usersApi.getMyStudent()

    expect(get).toHaveBeenNthCalledWith(1, "/auth/me", AUTH)
    expect(get).toHaveBeenNthCalledWith(2, "/users/students/7", AUTH)
    expect(result.data.id).toBe(7)
    expect(result.data.matric_number).toBe("CSC/2021/0007")
  })

  it("resolves an id use-my-student-id can actually hold", async () => {
    // The hook reads `query.data?.data.id ?? null`. Mapping the wrapper gives
    // it `undefined` and it falls to null — the state the wave-1 addendum was
    // raised to end, reached without an error to notice it by.
    get
      .mockResolvedValueOnce({ student: { id: 7 } })
      .mockResolvedValueOnce({ data: ONE })

    const query = { data: await usersApi.getMyStudent() }

    expect(query.data?.data.id ?? null).toBe(7)
  })

  it("getMyStudent throws for an account with no student record", async () => {
    get.mockResolvedValueOnce({ id: 1, student: null })

    await expect(usersApi.getMyStudent()).rejects.toThrow(
      "This account has no student record."
    )
    expect(get).toHaveBeenCalledTimes(1)
  })

  it("updateStudent reads the saved student out of `data`", async () => {
    patch.mockResolvedValue({ data: { ...ONE, status: "SUSPENDED" } })

    const result = await usersApi.updateStudent(7, { status: "SUSPENDED" })

    expect(result.data.id).toBe(7)
    expect(result.data.status).toBe("SUSPENDED")
    expect(result.message).toBe("Student updated")
  })
})

/**
 * THE FIVE INSTITUTION-WIDE COUNTS, AFTER THE ROUTE THAT NEVER SHIPPED.
 *
 * usersApi.getStats asked GET /users/stats, which is absent from every route
 * the API prints. It 404d on every call, and the surfaces behind it drew the
 * consequences instead of an error — most visibly /users, which rendered a
 * pie chart and a bar chart of `?? 0` series captioned "0 total users".
 *
 * It now composes the four real list reads and takes each figure from the
 * server's own `meta.total`. These cases pin the three things that would make
 * that composition quietly wrong rather than loudly broken.
 */
describe("the institution-wide counts", () => {
  /** Every URL asked, with the params it was asked with. */
  let asked: { url: string; params: Record<string, unknown> }[] = []

  const page = (total: number) => ({
    data: [],
    meta: { total, page: 1, limit: 1 },
  })

  beforeEach(() => {
    get.mockReset()
    asked = []
    get.mockImplementation(
      (url: string, config?: { params?: Record<string, unknown> }) => {
        asked.push({ url, params: config?.params ?? {} })
        if (url === "/users") {
          // The filtered read must be distinguishable from the unfiltered one,
          // or a test would pass for a getStats that asked twice unfiltered.
          return Promise.resolve(
            page(config?.params?.isActive === true ? 7 : 10)
          )
        }
        if (url === "/users/students") return Promise.resolve(page(6))
        if (url === "/users/lecturers") return Promise.resolve(page(3))
        if (url === "/users/staff") return Promise.resolve(page(2))
        return Promise.reject(new Error(`unexpected GET ${url}`))
      }
    )
  })

  it("reads every figure from the endpoint that owns it, and never the unbuilt route", async () => {
    const { data } = await usersApi.getStats()

    expect(data).toEqual({
      total_users: 10,
      active_users: 7,
      total_students: 6,
      total_tutors: 3,
      total_staff: 2,
    })

    expect(asked.map((a) => a.url)).not.toContain("/users/stats")
    // Exact, so a reinstated sixth call fails here rather than being absorbed
    // by allSettled the way the original 404 was.
    expect(asked.map((a) => a.url)).toEqual([
      "/users",
      "/users",
      "/users/students",
      "/users/lecturers",
      "/users/staff",
    ])
  })

  it("asks for the active count with the filter that narrows it", async () => {
    await usersApi.getStats()

    const users = asked.filter((a) => a.url === "/users")

    // Without this the two /users reads are identical requests, active_users
    // silently equals total_users, and "active vs inactive" draws a full bar
    // for every row. The API validates `isActive` and applies it
    // (ListUsersRequest + UserModuleService::listUsers), so the narrowing is
    // real — it just has to be asked for.
    expect(users).toHaveLength(2)
    expect(users[0].params.isActive).toBeUndefined()
    expect(users[1].params.isActive).toBe(true)
  })

  it("leaves a refused figure null and the rest standing", async () => {
    // A real configuration: /users/students needs `students.read` while
    // /users and /users/staff need `users.read`, so a role can hold some and
    // be refused others. One 403 must not blank the other four.
    get.mockImplementation(
      (url: string, config?: { params?: Record<string, unknown> }) => {
        asked.push({ url, params: config?.params ?? {} })
        if (url === "/users/students") return Promise.reject(new Error("403"))
        if (url === "/users") {
          return Promise.resolve(
            page(config?.params?.isActive === true ? 7 : 10)
          )
        }
        if (url === "/users/lecturers") return Promise.resolve(page(3))
        if (url === "/users/staff") return Promise.resolve(page(2))
        return Promise.reject(new Error(`unexpected GET ${url}`))
      }
    )

    const { data } = await usersApi.getStats()

    // Not toBeFalsy: 0 is falsy, and an assertion that passed for 0 would
    // pass for the defect this replaced.
    expect(data.total_students).toBeNull()
    expect(data.total_users).toBe(10)
    expect(data.total_tutors).toBe(3)
    expect(data.total_staff).toBe(2)
  })

  it("treats a response with no meta as uncounted, not as undefined", async () => {
    // `undefined` is not null: it slips past a `?? 0` guard only to arrive in
    // arithmetic as NaN, which renders worse than "—".
    get.mockImplementation((url: string) => {
      asked.push({ url, params: {} })
      if (url === "/users/staff") return Promise.resolve({ data: [] })
      return Promise.resolve(page(4))
    })

    const { data } = await usersApi.getStats()

    expect(data.total_staff).toBeNull()
    expect(Object.keys(data)).toContain("total_staff")
  })
})
