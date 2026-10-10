import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * What the resident's own client asks for, and — the half that matters — what
 * it cannot ask for.
 *
 * SELF-SCOPE IS THE API'S, PROVED OVER THE SERIALIZED BYTES, and this suite's
 * job is to show the client does not DEFEAT it. Two ways it could: by sending
 * an owner identifier it read from somewhere other than the session, and by
 * keying a cache entry on an identity so that one student's answer could be
 * served to another. So every path is asserted to carry no identifier, every
 * query key is asserted to be identity-free, and the file is asserted to
 * contain no staff path at all — a student shell that cannot address
 * `/accommodation/halls` cannot be talked into it.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import {
  myAccommodationApi,
  myAccommodationKeys,
  myAccommodationQueryOptions,
} from "./myAccommodationApi"

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>
const post = apiClient.post as unknown as ReturnType<typeof vi.fn>

const lastGetPath = () => String(get.mock.calls.at(-1)?.[0])
const lastPost = () => post.mock.calls.at(-1)

const SOURCE = readFileSync(
  path.join(process.cwd(), "src/services/myAccommodationApi.ts"),
  "utf8"
)

describe("the reads", () => {
  it("each ask the /me path and send the bearer", () => {
    get.mockResolvedValue({ data: { application: null } })
    void myAccommodationApi.application()
    expect(lastGetPath()).toBe("/accommodation/me/application")
    expect(get.mock.calls.at(-1)?.[1]).toEqual({ access_token: true })

    get.mockResolvedValue({ data: { residency: null } })
    void myAccommodationApi.residency()
    expect(lastGetPath()).toBe("/accommodation/me/residency")

    get.mockResolvedValue({ data: [] })
    void myAccommodationApi.repairs()
    expect(lastGetPath()).toBe("/accommodation/me/maintenance")

    get.mockResolvedValue({ data: [], meta: { hasPendingRequest: false } })
    void myAccommodationApi.requests()
    expect(lastGetPath()).toBe("/accommodation/me/requests")

    get.mockResolvedValue({ data: { cycle: null, student: {} } })
    void myAccommodationApi.cycle()
    expect(lastGetPath()).toBe("/accommodation/me/cycle")
    expect(get.mock.calls.at(-1)?.[1]).toEqual({ access_token: true })

    get.mockResolvedValue({ data: { halls: [] } })
    void myAccommodationApi.halls()
    expect(lastGetPath()).toBe("/accommodation/me/halls")
  })

  it("unwraps the applicant catalogue to the list the intro iterates", async () => {
    get.mockResolvedValue({ data: { halls: [{ id: 4, name: "Moremi Hall" }] } })

    // `/me/halls` nests under `halls`, as `/me/application` nests under
    // `application` — the two list reads in this tree (`maintenance`,
    // `requests`) do not, and a caller that guessed from those would read
    // `undefined.map`.
    await expect(myAccommodationApi.halls()).resolves.toEqual([
      { id: 4, name: "Moremi Hall" },
    ])
  })

  it("treats a null cycle as an answer, and still answers the caller's own facts", async () => {
    get.mockResolvedValue({
      data: { cycle: null, student: { matric: "UNILAG/2023/41207" } },
    })

    // `cycle: null` is an institution whose registry has not made one. The
    // `student` block is served beside it either way, which is what lets the
    // header draw when there is no cycle under it.
    const answer = await myAccommodationApi.cycle()

    expect(answer.cycle).toBeNull()
    expect(answer.student.matric).toBe("UNILAG/2023/41207")
  })

  it("reads the one-at-a-time gate from the server's meta, not from the page", async () => {
    get.mockResolvedValue({
      data: [{ id: 1, status: "APPROVED" }],
      meta: { hasPendingRequest: true },
    })

    const answer = await myAccommodationApi.requests()

    // The rows say APPROVED and the meta says one is pending. The meta wins,
    // because a list that is ever paged cannot be counted from a page.
    expect(answer.hasPendingRequest).toBe(true)
  })

  it("treats a null application and a null residency as answers, not faults", async () => {
    get.mockResolvedValue({ data: { application: null } })
    await expect(myAccommodationApi.application()).resolves.toBeNull()

    get.mockResolvedValue({ data: { residency: null } })
    await expect(myAccommodationApi.residency()).resolves.toBeNull()
  })
})

describe("the acts", () => {
  it("post the resident's own paths", () => {
    post.mockResolvedValue({ data: { residency: null, repair: null } })
    void myAccommodationApi.recordCondition(["Wardrobe"])
    expect(lastPost()?.[0]).toBe("/accommodation/me/residency/condition")
    expect(lastPost()?.[1]).toEqual({ faultyItems: ["Wardrobe"] })

    post.mockResolvedValue({ data: {} })
    void myAccommodationApi.reportRepair({
      category: "Plumbing",
      urgency: "NORMAL",
      description: "The tap leaks",
      mayEnter: true,
    })
    expect(lastPost()?.[0]).toBe("/accommodation/me/maintenance")

    void myAccommodationApi.requestRoomChange({
      reason: "My roommate plays music all night",
      preferredHallId: null,
    })
    expect(lastPost()?.[0]).toBe("/accommodation/me/requests/room-change")

    void myAccommodationApi.requestCheckOut({
      reason: "Graduating",
      leavingOn: "30 Nov 2026",
    })
    expect(lastPost()?.[0]).toBe("/accommodation/me/requests/check-out")

    void myAccommodationApi.giveUpBed()
    expect(lastPost()?.[0]).toBe("/accommodation/me/bed/give-up")

    void myAccommodationApi.acceptOffer("CARD")
    expect(lastPost()?.[0]).toBe("/accommodation/me/offer/accept")
    expect(lastPost()?.[1]).toEqual({ method: "CARD" })

    void myAccommodationApi.declineOffer()
    expect(lastPost()?.[0]).toBe("/accommodation/me/offer/decline")

    void myAccommodationApi.rejoinWaitlist()
    expect(lastPost()?.[0]).toBe("/accommodation/me/waitlist/rejoin")

    void myAccommodationApi.withdraw()
    expect(lastPost()?.[0]).toBe("/accommodation/me/application/withdraw")
    expect(lastPost()?.[1]).toBeUndefined()
  })

  it("submits and edits the same path by two different verbs", async () => {
    const form = {
      preferences: [4, 5],
      roomType: "any",
      anyHall: true,
      claimType: "none",
      acknowledgements: {
        pay: true,
        checkIn: true,
        rules: true,
        details: true,
      },
    }

    post.mockResolvedValue({ data: { application: { id: 11 } } })
    await expect(myAccommodationApi.submit(form)).resolves.toEqual({ id: 11 })
    expect(lastPost()?.[0]).toBe("/accommodation/me/application")
    expect(lastPost()?.[1]).toEqual(form)

    // THE EDIT IS A PUT TO THE SAME PATH, not a second POST: the two write a
    // different history line and a different audit token, and an edit must not
    // touch `submittedAt` — `fcfs` allocation orders the cohort by it.
    const put = apiClient.put as unknown as ReturnType<typeof vi.fn>
    put.mockResolvedValue({ data: { application: { id: 11 } } })

    await expect(myAccommodationApi.edit(form)).resolves.toEqual({ id: 11 })
    expect(put.mock.calls.at(-1)?.[0]).toBe("/accommodation/me/application")
  })

  it("omits the claim keys an edit did not touch, which is how a pending claim survives", async () => {
    const put = apiClient.put as unknown as ReturnType<typeof vi.fn>
    put.mockResolvedValue({ data: { application: { id: 11 } } })

    await myAccommodationApi.edit({
      preferences: [4],
      roomType: "any",
      anyHall: true,
      acknowledgements: {
        pay: true,
        checkIn: true,
        rules: true,
        details: true,
      },
    })

    // `EditApplicationRequest` reads an ABSENT `claimType` as "I did not touch
    // it" and a present one as the claim to write. A body that always carried
    // the key could only ever say `none`, and that used to delete the pending
    // claim and its document.
    const body = put.mock.calls.at(-1)?.[1] as Record<string, unknown>

    expect("claimType" in body).toBe(false)
    expect("claimDocument" in body).toBe(false)
  })

  it("names a repair by its id, which is the only id in this tree", () => {
    post.mockResolvedValue({ data: {} })

    void myAccommodationApi.confirmRepair(41)
    expect(lastPost()?.[0]).toBe("/accommodation/me/maintenance/41/confirm")

    void myAccommodationApi.reopenRepair(41)
    expect(lastPost()?.[0]).toBe("/accommodation/me/maintenance/41/reopen")
  })

  it("sends an empty list to confirm a room, which is how one call serves both", () => {
    post.mockResolvedValue({ data: { residency: null, repair: null } })

    void myAccommodationApi.recordCondition([])

    expect(lastPost()?.[1]).toEqual({ faultyItems: [] })
  })
})

describe("self-scope is not defeated here", () => {
  it("keys no cache entry on an identity", () => {
    expect(myAccommodationKeys.application).toEqual([
      "my-accommodation",
      "application",
    ])
    expect(myAccommodationKeys.residency).toEqual([
      "my-accommodation",
      "residency",
    ])
    expect(myAccommodationKeys.repairs).toEqual(["my-accommodation", "repairs"])
    expect(myAccommodationKeys.requests).toEqual([
      "my-accommodation",
      "requests",
    ])
    expect(myAccommodationKeys.cycle).toEqual(["my-accommodation", "cycle"])
    expect(myAccommodationKeys.halls).toEqual(["my-accommodation", "halls"])
  })

  it("takes no argument on any of the six reads", () => {
    expect(myAccommodationQueryOptions.application).toHaveLength(0)
    expect(myAccommodationQueryOptions.residency).toHaveLength(0)
    expect(myAccommodationQueryOptions.repairs).toHaveLength(0)
    expect(myAccommodationQueryOptions.requests).toHaveLength(0)

    // The two reads the no-application states are drawn from. Neither takes a
    // gender either: `/me/halls` filters on the caller's own record, and a
    // `?gender=` would let any student page the other half of the halls.
    expect(myAccommodationQueryOptions.cycle).toHaveLength(0)
    expect(myAccommodationQueryOptions.halls).toHaveLength(0)
  })

  it("names no owner identifier the client could send", () => {
    // The guard is structural on the server — there is no id in any of these
    // paths to change. This asserts the client has not added one back.
    //
    // `studentId` and `userId` are the two the staff rows carry and the `/me`
    // tree deliberately does not (MyAccommodationController:932-936), so
    // neither may appear as a field this file declares or fills.
    expect(SOURCE).not.toMatch(/studentId\s*[:=]/)
    expect(SOURCE).not.toMatch(/userId\s*[:=]/)

    // `matric` WAS BARRED BY A THIRD REGEX OF THE SAME SHAPE, AND HAD TO STOP
    // BEING. `GET /me/cycle` serves `data.student.matric` — the CALLER'S OWN,
    // resolved from the bearer through `ApplicantIdentity`
    // (MyAccommodationController:213) — and the drawn header prints it in
    // every one of the seven states (`acCycleLine`, accommodation.js:668). The
    // API suite asserts both halves of that already: the matric is findable on
    // `/me/cycle` read as its owner and absent from the same path read as
    // anybody else (AccommodationApplicantCatalogueAndCalendarTest:318-336).
    //
    // So the rule is narrowed to what this case's title always claimed — a
    // PARAMETER, something sent — and the two places one could be sent are the
    // path and the body. Both are asserted, here and below.
    const addressed = [...SOURCE.matchAll(/\$\{BASE\}(\/[^`$]*)/g)].map(
      (match) => match[1]
    )

    expect(addressed).not.toHaveLength(0)
    expect(addressed.some((p) => /matric/i.test(p))).toBe(false)
  })

  it("sends no owner identifier in the one body that carries a matric at all", () => {
    post.mockResolvedValue({ data: { application: null } })

    void myAccommodationApi.submit({
      preferences: [4],
      roomType: "any",
      anyHall: true,
      claimType: "none",
      roommateMatric: "UNILAG/2023/41208",
      acknowledgements: {
        pay: true,
        checkIn: true,
        rules: true,
        details: true,
      },
    })

    const body = lastPost()?.[1] as Record<string, unknown>

    // `roommateMatric` NAMES A COUNTERPARTY AND NOT THE ACTOR, which is the
    // distinction the narrowed rule above turns on: step 2 of the drawn form
    // asks the student to type it (accommodation.js:700), the pairing is
    // mutual-only, and the row it is written to is resolved from the bearer
    // regardless. What must not be here is a second key saying WHOSE
    // application this is.
    expect(Object.keys(body).filter((key) => /matric/i.test(key))).toEqual([
      "roommateMatric",
    ])
  })

  it("contains no staff path, so the student shell cannot reach one", () => {
    for (const staff of [
      "/accommodation/halls",
      "/accommodation/beds",
      "/accommodation/residents",
      "/accommodation/requests",
      "/accommodation/maintenance",
      "/accommodation/cycles",
      "/accommodation/charges",
      "/accommodation/damage-prices",
      "/accommodation/applications",
    ]) {
      expect(SOURCE).not.toContain(`"${staff}`)
      expect(SOURCE).not.toContain(`\`${staff}`)
    }
  })

  it("addresses every endpoint under the /me prefix", () => {
    const paths = [...SOURCE.matchAll(/\$\{BASE\}(\/[^`$]*)/g)].map(
      (match) => match[1]
    )

    expect(paths.length).toBeGreaterThanOrEqual(12)
    expect(paths.every((p) => p.startsWith("/me/"))).toBe(true)
  })
})
