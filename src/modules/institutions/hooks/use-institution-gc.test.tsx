// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SESSION_POLICIES } from "@/lib/session/policy"
import {
  DRAWER_GC_TIME,
  useInstitution,
} from "@/modules/institutions/hooks/use-institutions"

/**
 * That the institution record actually SURVIVES the idle deadline — B163 §3.
 *
 * WHY THIS IS NOT A TEST OF A CONSTANT. An earlier version of this assertion
 * only checked that `DRAWER_GC_TIME` exceeded the deadline, and deleting
 * `gcTime:` from the query outright left it green — the number was right and
 * reached nothing. This reads the option off the query React Query actually
 * registered, so the wiring is what is under test.
 *
 * The mechanism it protects: the console's session banner lives on
 * `/platform/signin`, a different route, so the idle deadline unmounts the
 * platform tree and the open drawer's query loses its only observer. On the
 * default five-minute collection the record is always gone before an operator
 * who was idle for thirty can be restored to it, and the drawer they are put
 * back on has nothing to draw.
 */

vi.mock("@/modules/institutions/services/institutions.service", () => ({
  institutionsService: {
    get: vi.fn(async () => ({ id: 41, name: "Bayero University Kano" })),
  },
}))

let root: ReturnType<typeof createRoot>
let host: HTMLElement

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
})

/** Mounts the real hook and hands back the query React Query registered. */
const registered = async (id: number) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  const Probe = () => {
    useInstitution(id)

    return null
  }

  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    )
  })

  const queries = client.getQueryCache().getAll()

  expect(queries).toHaveLength(1)

  return queries[0]
}

describe("how long an institution's record outlives its drawer", () => {
  const DEADLINE = SESSION_POLICIES.console.idleMinutes * 60 * 1000

  it("registers a gcTime that outlasts the deadline that unmounts the tree", async () => {
    const query = await registered(41)

    expect(query.gcTime).toBe(DRAWER_GC_TIME)
    expect(query.gcTime).toBeGreaterThan(DEADLINE)
  })

  it("is not left on React Query's five-minute default", async () => {
    // The default is what produced the blank drawer; naming it here means a
    // revert to it reddens rather than reading as a tidy-up.
    const query = await registered(41)

    expect(query.gcTime).not.toBe(5 * 60 * 1000)
    expect(query.gcTime).toBeGreaterThan(5 * 60 * 1000)
  })

  it("derives the span from the policy, so the two move together", () => {
    expect(DRAWER_GC_TIME).toBe(
      (SESSION_POLICIES.console.idleMinutes + 5) * 60 * 1000
    )
  })

  it("registers nothing at all for an id that cannot be read", async () => {
    // `enabled` still gates it: a drawer with no id must not fetch.
    const client = new QueryClient()

    const Probe = () => {
      useInstitution(0)

      return null
    }

    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)

    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>
      )
    })

    expect(client.getQueryCache().getAll()[0]?.state.fetchStatus).toBe("idle")
  })
})
