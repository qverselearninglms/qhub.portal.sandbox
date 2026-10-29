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
  duplicateField: vi.fn(),
  moveFieldToStep: vi.fn(),
  removeField: vi.fn(),
  updateSettings: vi.fn(),
  updateBranding: vi.fn(),
  uploadLogo: vi.fn(),
  publishVersion: vi.fn(),
}))

vi.mock(
  "@/modules/registration-form/services/registration-form.service",
  async (importOriginal) => {
    const actual = (await importOriginal()) as Record<string, unknown>

    /*
     * THE FACTORY IS MOCKED, NOT THE SINGLETON — B141 §1.2.
     *
     * The hooks used to call `registrationFormService` directly, so mocking
     * that export was enough. They now build their own instance per host
     * through `createRegistrationFormService(host)`, which closes the base
     * path over the host — so a mock on the singleton is simply bypassed and
     * these tests issue real fetches. That is how this failed: fourteen
     * ApiClientErrors against `http://localhost:3000/api/v1/...`.
     *
     * The singleton stays mocked too, for any caller that still reaches for
     * it, and both return the same object so a test cannot accidentally
     * assert against one while the hook used the other.
     */
    const stub = {
      addStep: mocks.addStep,
      removeStep: mocks.removeStep,
      duplicateField: mocks.duplicateField,
      moveFieldToStep: mocks.moveFieldToStep,
      removeField: mocks.removeField,
      updateSettings: mocks.updateSettings,
      updateBranding: mocks.updateBranding,
      uploadLogo: mocks.uploadLogo,
      publishVersion: mocks.publishVersion,
    }

    return {
      ...actual,
      createRegistrationFormService: () => stub,
      registrationFormService: stub,
    }
  }
)

import { registrationFormKeys } from "@/modules/registration-form/services/registration-form.service"
import {
  useAddStep,
  usePublishVersion,
  useUpdateBranding,
  useUpdateSettings,
  useUploadLogo,
  useDuplicateField,
  useMoveFieldToStep,
  useRemoveField,
  useRemoveStep,
} from "@/modules/registration-form/hooks/use-registration-form"
import { REGISTRY_HOST } from "@/modules/registration-form/host"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let client: QueryClient

const heldDraft = () => ({
  draft: { slug: "kasu", steps: [{ id: 1, title: "About you" }] },
  palette: [{ type: "text", addable: true }],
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
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.addStep.mockResolvedValue(writeAnswer())

    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft(REGISTRY_HOST)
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
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.addStep.mockResolvedValue(writeAnswer())

    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft(REGISTRY_HOST)
    ) as ReturnType<typeof heldDraft>

    expect(held.palette).toEqual([{ type: "text", addable: true }])
    expect(held.lockedFields).toEqual([{ key: "jamb", badge: null }])
  })

  it("merges a removal the same way", async () => {
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.removeStep.mockResolvedValue(writeAnswer())

    const box = mount(useRemoveStep as never)

    await act(async () => {
      await box.run?.({ stepId: 1 } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft(REGISTRY_HOST)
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

    expect(
      client.getQueryData(registrationFormKeys.draft(REGISTRY_HOST))
    ).toBeUndefined()
  })

  /** It does not refetch: the server has just sent the new state. */
  /**
   * THE HOOKS THAT TAKE TWO ARGUMENTS MUST FORWARD BOTH.
   *
   * A one-argument hook cannot get this wrong, and every earlier builder
   * write took one. These take two, and the service signature is positional,
   * so a hook that dropped the second or swapped the pair would typecheck
   * and fail only against a live server — a mutation replacing the label
   * with an empty string survived the whole suite before these.
   */
  it("forwards both the field and the label to a duplicate", async () => {
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.duplicateField.mockResolvedValue(writeAnswer())

    const box = mount(useDuplicateField as never)

    await act(async () => {
      await box.run?.({ fieldId: 11, label: "Full name (copy)" } as never)
    })

    expect(mocks.duplicateField).toHaveBeenCalledWith(11, "Full name (copy)")
  })

  it("forwards both the field and the step to a move", async () => {
    /* 11 and 2 differ, so a hook passing the same argument twice is visible. */
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.moveFieldToStep.mockResolvedValue(writeAnswer())

    const box = mount(useMoveFieldToStep as never)

    await act(async () => {
      await box.run?.({ fieldId: 11, stepId: 2 } as never)
    })

    expect(mocks.moveFieldToStep).toHaveBeenCalledWith(11, 2)
  })

  it("deletes exactly the field it was handed", async () => {
    /* A single-argument hook still forwards a VALUE, and an off-by-one or a
     * swapped id deletes the wrong row — irreversibly, on this route. */
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.removeField.mockResolvedValue(writeAnswer())

    const box = mount(useRemoveField as never)

    await act(async () => {
      await box.run?.({ fieldId: 11 } as never)
    })

    expect(mocks.removeField).toHaveBeenCalledWith(11)
  })

  it("merges a duplicate's answer like every other write", async () => {
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.duplicateField.mockResolvedValue(writeAnswer())

    const box = mount(useDuplicateField as never)

    await act(async () => {
      await box.run?.({ fieldId: 11, label: "x" } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft(REGISTRY_HOST)
    ) as ReturnType<typeof heldDraft>

    expect(held.draft.steps[0]?.title).toBe("Renamed")
    expect(held.palette).toEqual([{ type: "text", addable: true }])
  })

  it("hands the chosen file straight through", async () => {
    /* The one hook whose argument is a File. A mutation replacing it with an
     * empty one typechecks and uploads nothing a registrar chose. */
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.uploadLogo.mockResolvedValue(writeAnswer())

    const file = new File(["x"], "mark.png", { type: "image/png" })
    const box = mount(useUploadLogo as never)

    await act(async () => {
      await box.run?.({ file } as never)
    })

    expect(mocks.uploadLogo).toHaveBeenCalledWith(file)
  })

  it("hands the branding patch straight through", async () => {
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.updateBranding.mockResolvedValue(writeAnswer())

    const box = mount(useUpdateBranding as never)

    await act(async () => {
      await box.run?.({ logo: null } as never)
    })

    expect(mocks.updateBranding).toHaveBeenCalledWith({ logo: null })
  })

  it("merges an upload's answer like every other write", async () => {
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.uploadLogo.mockResolvedValue(writeAnswer())

    const box = mount(useUploadLogo as never)

    await act(async () => {
      await box.run?.({ file: new File(["x"], "mark.png") } as never)
    })

    const held = client.getQueryData(
      registrationFormKeys.draft(REGISTRY_HOST)
    ) as ReturnType<typeof heldDraft>

    expect(held.draft.steps[0]?.title).toBe("Renamed")
    expect(held.palette).toEqual([{ type: "text", addable: true }])
  })

  it("hands the settings patch straight through", async () => {
    /* The one builder write whose argument IS the body — every other hook
     * takes a named shape and composes. */
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.updateSettings.mockResolvedValue(writeAnswer())

    const box = mount(useUpdateSettings as never)

    await act(async () => {
      await box.run?.({ lateUntil: null } as never)
    })

    expect(mocks.updateSettings).toHaveBeenCalledWith({ lateUntil: null })
  })

  /**
   * THE ONE WRITE THAT INVALIDATES RATHER THAN SPLICES. Publishing answers the
   * new VERSION row, not `{ draft, checklist }`, so there is nothing to merge
   * into the draft cache — and the header's chip, its publish label and the
   * tab's list are all derived from the versions read, which must be refetched.
   */
  it("invalidates the versions read after publishing", async () => {
    client.setQueryData(registrationFormKeys.versions(REGISTRY_HOST), {
      liveVersion: 1,
      publicUrl: "x",
      rows: [],
    })
    mocks.publishVersion.mockResolvedValue({ version: 2, live: true })

    const seen: unknown[][] = []
    const spy = client.invalidateQueries.bind(client)

    client.invalidateQueries = ((filters?: { queryKey?: unknown[] }) => {
      seen.push(filters?.queryKey ?? [])

      return spy(filters as never)
    }) as typeof client.invalidateQueries

    const box = mount(usePublishVersion as never)

    await act(async () => {
      await box.run?.(undefined as never)
    })

    expect(seen).toEqual([registrationFormKeys.versions(REGISTRY_HOST)])
  })

  it("does not invalidate the draft it just replaced", async () => {
    client.setQueryData(registrationFormKeys.draft(REGISTRY_HOST), heldDraft())
    mocks.addStep.mockResolvedValue(writeAnswer())

    const invalidate = vi.spyOn(client, "invalidateQueries")
    const box = mount(useAddStep as never)

    await act(async () => {
      await box.run?.({ title: "New step" } as never)
    })

    expect(invalidate).not.toHaveBeenCalled()
  })
})
