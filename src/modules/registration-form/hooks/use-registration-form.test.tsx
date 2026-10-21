// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE BUILDER WRITES' CACHE MERGE — S9A.2a.
 *
 * This is the one piece of the transport that can be wrong in a way no
 * service test would notice: a write answers `{ draft, checklist }`, the
 * cache holds four keys, and a caller that set the whole entry from a write
 * response would blank the palette and the locked fields. The palette is what
 * the field editor gates every control on, so blanking it would empty the
 * inspector on the first rename.
 */
const mocks = vi.hoisted(() => ({
  addStep: vi.fn(),
  removeStep: vi.fn(),
}))

vi.mock(
  "@/modules/registration-form/services/registration-form.service",
  async (importOriginal) => {
    const actual = (await importOriginal()) as Record<string, unknown>

    return {
      ...actual,
      registrationFormService: {
        addStep: mocks.addStep,
        removeStep: mocks.removeStep,
      },
    }
  }
)

import { registrationFormKeys } from "@/modules/registration-form/services/registration-form.service"
import {
  useAddStep,
  useRemoveStep,
} from "@/modules/registration-form/hooks/use-registration-form"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let client: QueryClient

const heldDraft = () => ({
  draft: { slug: "kasu", steps: [{ id: 1, title: "About you" }] },
  palette: [{ type: "short_answer", addable: true }],
  lockedFields: [{ key: "jamb", badge: null }],
  checklist: { blocks: [], warns: [], informs: [], canPublish: true },
})

const writeAnswer = () => ({
  draft: { slug: "kasu", steps: [{ id: 1, title: "Renamed" }] },
  checklist: {
    blocks: [{ code: "STEP_HAS_NO_TITLE", context: { stepId: 2 } }],
    warns: [],
    informs: [],
    canPublish: false,
  },
})

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { retry: false },
    },
  })
  mocks.addStep.mockReset()
  mocks.removeStep.mockReset()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

/** Mounts a harness that exposes the mutation to the test. */
function mount(use: () => { mutateAsync: (args: never) => Promise<unknown> }) {
  const box: { run?: (args: never) => Promise<unknown> } = {}

  function Harness() {
    box.run = use().mutateAsync

    return null
  }

  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>
    )
  })

  return box
}

describe("a builder write's cache merge", () => {
  it("replaces the draft and the checklist", async () => {
    client.setQueryData(registrationFormKeys.draft(), heldDraft())
    mocks.addStep.mockResolvedValue(writeAnswer())

    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft()
    ) as ReturnType<typeof heldDraft>

    expect(held.draft.steps[0]?.title).toBe("Renamed")
    expect(held.checklist.canPublish).toBe(false)
    expect(held.checklist.blocks).toHaveLength(1)
  })

  /**
   * THE TWO KEYS THE WRITE DOES NOT SEND MUST SURVIVE. This is the assertion
   * the whole merge exists for.
   */
  it("keeps the palette and the locked fields, which a write never resends", async () => {
    client.setQueryData(registrationFormKeys.draft(), heldDraft())
    mocks.addStep.mockResolvedValue(writeAnswer())

    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft()
    ) as ReturnType<typeof heldDraft>

    expect(held.palette).toEqual([{ type: "short_answer", addable: true }])
    expect(held.lockedFields).toEqual([{ key: "jamb", badge: null }])
  })

  it("merges a removal the same way", async () => {
    client.setQueryData(registrationFormKeys.draft(), heldDraft())
    mocks.removeStep.mockResolvedValue(writeAnswer())

    const box = mount(useRemoveStep as never)

    await act(async () => {
      await box.run?.({ stepId: 1 } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft()
    ) as ReturnType<typeof heldDraft>

    expect(held.draft.steps[0]?.title).toBe("Renamed")
    expect(held.palette).toHaveLength(1)
  })

  /**
   * AND IT SEEDS NOTHING. A write cannot precede the read that drew its
   * control, so this is defensive — but seeding a half entry from a write
   * would leave the palette undefined, which is the one shape the surface
   * cannot draw.
   */
  it("writes nothing when the cache is empty", async () => {
    mocks.addStep.mockResolvedValue(writeAnswer())

    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    expect(client.getQueryData(registrationFormKeys.draft())).toBeUndefined()
  })

  /** It does not refetch: the server has just sent the new state. */
  it("does not invalidate the draft it just replaced", async () => {
    client.setQueryData(registrationFormKeys.draft(), heldDraft())
    mocks.addStep.mockResolvedValue(writeAnswer())

    const invalidate = vi.spyOn(client, "invalidateQueries")
    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    expect(invalidate).not.toHaveBeenCalled()
  })
})
