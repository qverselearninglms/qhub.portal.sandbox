import apiClient, { createApiQueryOptions } from "@/lib/clients/apiClient"

/**
 * The resident's own half of the accommodation module — `/accommodation/me/*`
 * and nothing else.
 *
 * SEPARATE FROM A STAFF CLIENT, DELIBERATELY, AND FOR TWO REASONS. The first
 * is the wire: every staff read in this module serves money as the pair
 * `{ minor, display }` (`PresentsAccommodation::money()`), and the `/me` tree
 * serves bare `*Minor` integers. A reader that silently accepted both would
 * eventually format a kobo integer as naira. The second is reach: the student
 * shell must not be able to address a staff path at all, and the cheapest way
 * to guarantee that is for the file it imports to contain none.
 *
 * SELF-SCOPE IS THE API'S AND IS NOT RE-IMPLEMENTED HERE. Not one path below
 * carries an owner identifier: the application, the offer, the residency and
 * the bed are resolved from the bearer inside `AuthorizesResident`, and the two
 * acts that do name a row — confirming and reopening a repair — are narrowed to
 * the caller's own student record inside the query and asserted again in the
 * service. So there is nothing to pass and nothing to get wrong; what this file
 * must not do is DEFEAT that, which is why no query key here is keyed by a
 * student id and why nothing reads an id out of anything but the session.
 *
 * ONE QUERY KEY PER READ, unkeyed by identity. The answer depends on the bearer
 * and the host, neither of which is an argument, so there is nothing to key by
 * — the same reasoning `tenantFeatureApi` writes down. A sign-out empties the
 * cache, as it does for every other read on these pages.
 *
 * ALL FIVE READS ARE BEHIND `feature:accommodation`, so each can answer 403
 * with the B81 #5 envelope. That is read by `@/modules/learn/data/accommodation
 * Gate`, not here: a service that translated a refusal into a view state would
 * put copy in the wrong layer.
 */

const AUTH = { access_token: true }

const BASE = "/accommodation"

/** The four phases of a cycle a resident's screen can see it in. */
export type MyCyclePhase =
  | "draft"
  | "open"
  | "closed"
  | "offers"
  | "checkin"
  | "session"

export type WireMyApplicationCycle = {
  id: number
  phase: MyCyclePhase
  offerHours: number
  /** 100 before check-in opens, 50 after — the cycle's own, never computed. */
  refundPercent: number
}

export type WireMyClaim = {
  /** "medical" · "final" · "fresher" · "intl" · "sports" · "union" · "none". */
  type: string
  /** "PENDING" · "VERIFIED" · "REJECTED" · "NONE". */
  status: string
  note: string | null
  /** The registry's words, when it rejected the claim. */
  reason: string | null
}

export type WireMyBed = {
  id: number
  /** "Moremi Hall · Room A104 · Bed B" — composed server-side. */
  label: string
  hall: string | null
  warden: string | null
  roomNumber: string | null
  letter: string
}

export type WireMyApplication = {
  id: number
  status: string
  level: string | null
  gender: string | null
  /** Hall IDS, in the student's own order. Not names — see the slice report. */
  preferences: number[]
  roomType: string
  roomTypeLabel: string | null
  anyHall: boolean
  roommateMatric: string | null
  waitlistRank: number | null
  rejoined: boolean
  /** The server's own gate on "Rejoin the waitlist". Never recomputed here. */
  canRejoinWaitlist: boolean
  /** The server's own gate on editing the choices. */
  isEditable: boolean
  submittedAt: string | null
  offeredAt: string | null
  expiresAt: string | null
  paidReference: string | null
  paidAmountMinor: number | null
  cycle: WireMyApplicationCycle | null
  claim: WireMyClaim | null
  bed: WireMyBed | null
  /** Newest first, as both drawn readers scan it. */
  history: { body: string; at: string | null }[]
}

export type WireMyResidencyPlace = {
  label: string
  hall: string | null
  warden: string | null
  roomNumber: string | null
  block: string | null
  floor: number | null
  letter: string
}

export type WireMyCondition = {
  /** "pending" · "confirmed" · "disputed". */
  state: string
  /** What the resident reported, when they reported anything. */
  items: string[]
  recordedAt: string | null
  dueAt: string | null
  overdue: boolean
  hoursAllowed: number
  /** The hall office's own list — what the form has to tick. */
  itemsOffered: string[]
}

export type WireMyRoommate = {
  bedLetter: string
  /** True for a hall-register occupant, whose name this API does not hold. */
  imported: boolean
  name: string | null
  level: string | null
  program: string | null
}

export type WireMyResidency = {
  id: number
  checkedInAt: string | null
  keyNumber: string | null
  place: WireMyResidencyPlace | null
  condition: WireMyCondition
  roommates: WireMyRoommate[]
}

export type WireMyRepair = {
  id: number
  reference: string
  category: string
  /** "NORMAL" · "URGENT". */
  urgency: string
  description: string
  status: string
  mayEnter: boolean
  hall: string | null
  /** The tradesperson, or null while nobody is on it. */
  assignee: string | null
  fixNote: string | null
  reportedAt: string | null
  dueAt: string | null
  /** Derived server-side, so no drawn button is offered for a refusing state. */
  canConfirm: boolean
  canReopen: boolean
  history: { body: string; at: string | null }[]
}

export type WireMyRequest = {
  id: number
  /** "ROOM_CHANGE" · "CHECK_OUT". */
  kind: string
  /** "PENDING" · "APPROVED" · "DECLINED" · "DONE". */
  status: string
  reason: string
  preferredHall: string | null
  leavingOn: string | null
  requestedAt: string | null
  decidedAt: string | null
  /** The office's answer, read as written. */
  declineReason: string | null
  /** The bed they were moved to, when the office approved a room change. */
  movedTo: string | null
}

export type ReportRepairBody = {
  category: string
  urgency: string
  description: string
  mayEnter: boolean
}

export type RoomChangeBody = {
  reason: string
  /** Absent means "same hall", which is what a null says to the service. */
  preferredHallId: number | null
}

export type CheckOutBody = {
  reason: string
  /** The day they are leaving, as the student typed it. */
  leavingOn: string
}

/** "CARD" · "BANK_TRANSFER" · "USSD" — the three the dialog draws a chip for. */
export type AcceptOfferMethod = "CARD" | "BANK_TRANSFER" | "USSD"

/**
 * What `PaymentService::initiatePayment()` hands back, per its own return
 * annotation. `checkoutUrl` is where the student goes to pay, and it is null
 * for a method that opens no hosted page.
 */
export type WireCheckout = {
  paymentId: number
  referenceNumber: string
  checkoutUrl: string | null
  status: string
  amount: string
  currency: string
}

export type WireMyCharge = {
  id: number
  reference: string
  kind: string
  status: string
  amountMinor: number
  refundMinor: number | null
  place: string | null
  invoiceId: number | null
}

export const myAccommodationApi = {
  /** Where the caller stands. 200 with a null application IS a state. */
  application: async (): Promise<WireMyApplication | null> =>
    (
      await apiClient.get<{ data: { application: WireMyApplication | null } }>(
        `${BASE}/me/application`,
        AUTH
      )
    ).data.application,

  /** The slip, the roommates and the condition. Null before check-in. */
  residency: async (): Promise<WireMyResidency | null> =>
    (
      await apiClient.get<{ data: { residency: WireMyResidency | null } }>(
        `${BASE}/me/residency`,
        AUTH
      )
    ).data.residency,

  repairs: async (): Promise<WireMyRepair[]> =>
    (
      await apiClient.get<{ data: WireMyRepair[] }>(
        `${BASE}/me/maintenance`,
        AUTH
      )
    ).data,

  /**
   * The caller's requests, and whether one is still waiting.
   *
   * `hasPendingRequest` is the server's, and it is the drawn gate on both "Ask
   * for a room change" and "Check out early" — one at a time. Counted from the
   * page here, it would be the same number today and a wrong one the moment the
   * list is ever paged.
   */
  requests: async (): Promise<{
    rows: WireMyRequest[]
    hasPendingRequest: boolean
  }> => {
    const body = await apiClient.get<{
      data: WireMyRequest[]
      meta: { hasPendingRequest: boolean }
    }>(`${BASE}/me/requests`, AUTH)

    return { rows: body.data, hasPendingRequest: body.meta.hasPendingRequest }
  },

  /**
   * Confirm the room's condition, or report what is wrong with it.
   *
   * ONE CALL FOR BOTH, because it is one act with one button whose label
   * changes: an empty list confirms, a non-empty one disputes and comes back
   * with the repair it raised.
   */
  recordCondition: async (
    faultyItems: string[]
  ): Promise<{
    residency: WireMyResidency
    repair: { id: number; reference: string; status: string } | null
  }> =>
    (
      await apiClient.post<
        {
          data: {
            residency: WireMyResidency
            repair: { id: number; reference: string; status: string } | null
          }
        },
        { faultyItems: string[] }
      >(`${BASE}/me/residency/condition`, { faultyItems }, AUTH)
    ).data,

  reportRepair: async (body: ReportRepairBody): Promise<WireMyRepair> =>
    (
      await apiClient.post<{ data: WireMyRepair }, ReportRepairBody>(
        `${BASE}/me/maintenance`,
        body,
        AUTH
      )
    ).data,

  confirmRepair: async (id: number): Promise<WireMyRepair> =>
    (
      await apiClient.post<{ data: WireMyRepair }>(
        `${BASE}/me/maintenance/${id}/confirm`,
        undefined,
        AUTH
      )
    ).data,

  reopenRepair: async (id: number): Promise<WireMyRepair> =>
    (
      await apiClient.post<{ data: WireMyRepair }>(
        `${BASE}/me/maintenance/${id}/reopen`,
        undefined,
        AUTH
      )
    ).data,

  requestRoomChange: async (body: RoomChangeBody): Promise<WireMyRequest> =>
    (
      await apiClient.post<{ data: WireMyRequest }, RoomChangeBody>(
        `${BASE}/me/requests/room-change`,
        body,
        AUTH
      )
    ).data,

  requestCheckOut: async (body: CheckOutBody): Promise<WireMyRequest> =>
    (
      await apiClient.post<{ data: WireMyRequest }, CheckOutBody>(
        `${BASE}/me/requests/check-out`,
        body,
        AUTH
      )
    ).data,

  /**
   * Give up a paid bed.
   *
   * The refund is a RECORD and not a payout — no provider refund is called —
   * and the percentage is the cycle's own, so the figure the confirm quoted and
   * the figure recorded come from the same place. Idempotent server-side: a
   * second call returns the refund charge the first one raised.
   */
  giveUpBed: async (): Promise<{
    refund: WireMyCharge
    application: WireMyApplication
  }> =>
    (
      await apiClient.post<{
        data: { refund: WireMyCharge; application: WireMyApplication }
      }>(`${BASE}/me/bed/give-up`, undefined, AUTH)
    ).data,

  /**
   * Accept the offer by paying for it — which opens a GATEWAY CHECKOUT.
   *
   * It does NOT move the application to PAID: the bed is confirmed by the
   * payment-verification hook, which no client can observe. See the slice
   * report on what that does to the drawn dialog's `busy` → `done` phases.
   */
  acceptOffer: async (
    method: AcceptOfferMethod
  ): Promise<{ charge: WireMyCharge; checkout: WireCheckout }> =>
    (
      await apiClient.post<
        { data: { charge: WireMyCharge; checkout: WireCheckout } },
        { method: AcceptOfferMethod }
      >(`${BASE}/me/offer/accept`, { method }, AUTH)
    ).data,

  declineOffer: async (): Promise<WireMyApplication> =>
    (
      await apiClient.post<{ data: { application: WireMyApplication } }>(
        `${BASE}/me/offer/decline`,
        undefined,
        AUTH
      )
    ).data.application,

  rejoinWaitlist: async (): Promise<WireMyApplication> =>
    (
      await apiClient.post<{ data: { application: WireMyApplication } }>(
        `${BASE}/me/waitlist/rejoin`,
        undefined,
        AUTH
      )
    ).data.application,
}

export const myAccommodationKeys = {
  application: ["my-accommodation", "application"] as const,
  residency: ["my-accommodation", "residency"] as const,
  repairs: ["my-accommodation", "repairs"] as const,
  requests: ["my-accommodation", "requests"] as const,
}

export const myAccommodationQueryOptions = {
  application: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.application,
      queryFn: async () => await myAccommodationApi.application(),
    }),

  residency: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.residency,
      queryFn: async () => await myAccommodationApi.residency(),
    }),

  repairs: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.repairs,
      queryFn: async () => await myAccommodationApi.repairs(),
    }),

  requests: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.requests,
      queryFn: async () => await myAccommodationApi.requests(),
    }),
}
