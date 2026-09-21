import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * What the two destructive announcement mutations say afterwards.
 *
 * Both used to describe an outcome the API does not produce. Cancelling said
 * the announcement "is a draft again" while AnnouncementService::cancelSchedule
 * sets is_cancelled, drops the time and refuses to publish it afterwards — so
 * operators went looking for a draft row that was gone. Deleting said "Draft
 * deleted" while the canvas (MI:2031-2033) puts Delete on sent rows only, so a
 * draft is the one thing that button never deletes.
 *
 * The delete failure is pinned too, for a reason that outlives this slice:
 * PlatformAnnouncementController::destroy still refuses a published row with
 * 409 "Unpublish this announcement before deleting it.", and until that half
 * lands (see the slice's openIssues) the refusal's own words are the only
 * thing telling the operator why the row is still there. errorMessage() lifts
 * them off the body; the generic fallback would bury them.
 *
 * The suite is node-only (see vitest.config.ts), so react-query is replaced by
 * an identity useMutation: what is under test is the onSuccess/onError each
 * hook hands it, which is the function react-query calls.
 */

const { toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}))

vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

// The service is imported for its mutationFns, which no test here calls.
vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

import {
  useCancelAnnouncementSchedule,
  useDeleteAnnouncement,
} from "@/modules/announcements/hooks/use-announcements"

type Mutation = {
  onSuccess: (...args: unknown[]) => void
  onError: (error: unknown) => void
}

/*
 * Not a render: useMutation is mocked above, so each call below reads back the
 * options the hook builds rather than mounting anything.
 */
/* eslint-disable react-hooks/rules-of-hooks */

const deleting = () => useDeleteAnnouncement() as unknown as Mutation
const cancelling = () => useCancelAnnouncementSchedule() as unknown as Mutation

/* eslint-enable react-hooks/rules-of-hooks */

/** The refusal destroy sends today for any published announcement. */
const publishedRefusal = {
  status: 409,
  message: "Conflict",
  data: { message: "Unpublish this announcement before deleting it." },
}

beforeEach(() => {
  toastError.mockClear()
  toastSuccess.mockClear()
})

describe("deleting an announcement", () => {
  it("does not call the deleted row a draft", () => {
    deleting().onSuccess()

    expect(toastSuccess).toHaveBeenCalledWith("Announcement deleted")
    expect(toastSuccess).not.toHaveBeenCalledWith("Draft deleted")
  })

  it("shows the API's refusal rather than a generic retry", () => {
    deleting().onError(publishedRefusal)

    expect(toastError).toHaveBeenCalledWith("Could not delete that", {
      description: "Unpublish this announcement before deleting it.",
    })
  })
})

describe("cancelling a scheduled announcement", () => {
  it("does not promise a draft the API does not leave behind", () => {
    cancelling().onSuccess()

    const [said] = toastSuccess.mock.calls[0] as [string]

    expect(said).toBe("Announcement cancelled")
    expect(said).not.toMatch(/draft/i)
  })

  it("says it is still scheduled when the cancel fails", () => {
    cancelling().onError({})

    expect(toastError).toHaveBeenCalledWith("Could not cancel that schedule", {
      description: "It is still scheduled.",
    })
  })
})
