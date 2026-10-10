import apiClient from "@/lib/clients/apiClient"

/**
 * Accommodation & hostels — the STAFF surface of `/api/v1/accommodation`
 * (B75; API routes/api/accommodation.php).
 *
 * ONLY THE STAFF TREE IS HERE. The `/me` routes answer bare `*Minor` integers
 * where every read below answers the `{ minor, display }` pair, and a single
 * reader that accepted both would eventually format a kobo integer as naira.
 * The student side gets its own file for that reason; nothing in the portal
 * shell can reach a `/me` path through this one.
 *
 * EVERY STAFF READ CALLS `requireStaff()` SERVER-SIDE, so a student holding
 * `accommodation.read` is refused these paths whatever the client asks.
 *
 * PAGING is `?perPage=`, and the API's own `PAGE_SIZES` is exactly `[8, 16,
 * 32]` — the three chips the canvas draws. An unknown size is SNAPPED to the
 * nearest rather than refused, so the drawn control cannot ask for a page the
 * server will not give.
 */

const AUTH = { access_token: true } as const

const ROOT = "/accommodation"

/** `{ minor, display }` — the only money shape on the staff tree. */
export type Money = { minor: number; display: string }

export type PageMeta = {
  total: number
  currentPage: number
  lastPage: number
  perPage: number
}

/** The three page sizes the API accepts, which are the three chips drawn. */
export const ACC_PAGE_SIZES = [8, 16, 32] as const

export type AccPageSize = (typeof ACC_PAGE_SIZES)[number]

export type CyclePhase =
  | "draft"
  | "open"
  | "closed"
  | "offers"
  | "checkin"
  | "session"

export type CycleRow = {
  id: number
  sessionId: number
  phase: string
  method: string
  offerHours: number
  ballotSeed: number
  /** `{ "200L": true }` — the institution's own levels, not a fixed 100L–500L. */
  eligibleLevels: Record<string, boolean>
  priorityGroups: Record<string, boolean>
  appOpenAt: string | null
  appCloseAt: string | null
  allocDate: string | null
  checkinFrom: string | null
  checkinTo: string | null
  ranAt: string | null
  /** Server-enforced rules, read rather than recomputed (API's own note). */
  autoOffersFreedBeds: boolean
  refundPercent: number
  methodEditable: boolean
}

/**
 * One room type's price in one cycle — THE READ SHAPE, and a LIST not a map.
 *
 * `GET /cycles/{cycle}` serves these ordered by `room_type`, where the write
 * below sends a map KEYED by it. The two are deliberately separate types: this
 * one carries the formatted amount, the beds-per-room, the server's own label
 * and `billable`, none of which the endpoint accepts, and `SaveCycleSettings`
 * carries `amountMinor` and `feeTypeId`, which is all of it the endpoint takes.
 * One type serving both is how a read and a write end up disagreeing about
 * whether a cycle can be charged.
 */
export type CycleFee = {
  roomType: string
  amount: Money
  bedsPerRoom: number | null
  /** `RoomTypeFee::LABELS` — "En-suite · 2 per room". */
  label: string
  feeTypeId: number | null
  /** `feeTypeId !== null` — whether this room type can be charged at all. */
  billable: boolean
}

/**
 * The cycle AND its fee map, which is what `GET /cycles/{cycle}` serves and
 * what `PUT /cycles/{cycle}` answers with.
 *
 * NOT `CycleRow`, because `GET /cycles` — the list — serves `cycleRow()` alone
 * and has no `fees` key on it at all. Only the two single-cycle endpoints
 * answer this shape, so only the reads typed with it may read `fees`.
 */
export type CycleWithFees = CycleRow & { fees: CycleFee[] }

export type HallBeds = {
  occupied: number
  reserved: number
  vacant: number
  blocked: number
  total: number
}

export type HallRow = {
  id: number
  code: string
  name: string
  gender: string
  warden: string | null
  roomType: string
  blocks: string[]
  floors: number
  roomsPerFloor: number
  bedsPerRoom: number
  closedToAllocation: boolean
  bedCount: number
}

/** `GET /halls` adds the four counts the drawn bar is built from. */
export type HallWithBeds = HallRow & { beds: HallBeds }

export type BedRow = {
  id: number
  roomId: number
  letter: string
  state: string
  stateLabel: string
  keyNumber: string | null
  blockReason: string | null
  blockedBy: string | null
}

export type ClaimRow = {
  id: number
  applicationId: number
  type: string
  status: string
  auto: boolean
  rejectReason: string | null
  verifiedBy: number | null
  decidedAt: string | null
  hasDocument: boolean
  /** Reviewers only (`accommodation.manage`); absent for everyone else. */
  note?: string | null
  documentPath?: string | null
}

export type ApplicationRow = {
  id: number
  cycleId: number
  studentId: number | null
  userId: number | null
  name: string
  matric: string
  level: string | null
  gender: string | null
  programme: string | null
  status: string
  prefs: string[]
  roomType: string
  anyHall: boolean
  roommateMatric: string | null
  waitlistRank: number | null
  rejoined: boolean
  submittedAt: string | null
  offeredAt: string | null
  expiresAt: string | null
  paidReference: string | null
  paidAmount: Money
  bed: { id: number; label: string; state: string } | null
  claim: ClaimRow | null
  manuallyAllocatable: boolean
  holdsABed: boolean
}

/** `GET /applications/{id}` — already sorted newest-first by the server. */
export type ApplicationDetail = ApplicationRow & {
  history?: { body: string; occurredAt: string | null }[]
  residency?: {
    id: number
    checkedInAt: string | null
    keyNumber: string | null
    notes: string | null
    checkedInBy: string | null
    inventoryState: string
    inventoryItems: string[]
    inventoryAt: string | null
  } | null
}

export type RoomRow = {
  id: number
  roomNumber: string
  block: string
  floor: number
  capacity: number
  /** OCCUPIED only — a reserved bed is not somebody living there yet. */
  occupied: number
  beds: BedRow[]
}

export type BedDetail = BedRow & {
  label: string
  hall: HallRow | null
  application: ApplicationRow | null
  occupant: {
    imported: boolean
    /** NULL for a hall-register occupant: this API has no name for them. */
    name: string | null
    matric: string | null
    status: string
  } | null
}

export type ResidentRow = {
  bed: BedRow & { label: string }
  hall: HallRow | null
  imported: boolean
  name: string | null
  matric: string | null
  status: string
  applicationId: number | null
}

export type MaintenanceRow = {
  id: number
  reference: string
  hallId: number | null
  roomId: number | null
  bedId: number | null
  residentName: string | null
  residentMatric: string | null
  category: string
  urgency: string
  description: string
  mayEnter: boolean
  status: string
  assignee: string | null
  fixNote: string | null
  reportedAt: string | null
  dueAt: string | null
  /** The SERVER'S overdue — false for a RESOLVED row past its date. */
  overdue: boolean
  open: boolean
}

export type ResidentRequestRow = {
  id: number
  kind: string
  status: string
  applicationId: number | null
  residentName: string | null
  residentMatric: string | null
  reason: string
  preferredHallId: number | null
  leavingOn: string | null
  requestedAt: string | null
  decidedAt: string | null
  declineReason: string | null
  bed: { id: number; label: string } | null
  movedToBedId: number | null
}

export type ChargeRow = {
  id: number
  reference: string
  kind: string
  status: string
  applicationId: number | null
  studentId: number | null
  userId: number | null
  amount: Money
  refundAmount: Money
  place: string | null
  items: string[]
  chargedAt: string | null
  refundedAt: string | null
  invoiceId: number | null
  paymentId: number | null
  refundPayable: boolean
  /** Joined on by the list, null when the charge has no application. */
  name: string | null
  matric: string | null
}

/** `GET /cycles/{c}/charges` carries the four tiles over the WHOLE cycle. */
export type ChargeMeta = PageMeta & {
  collected: Money
  refundsDue: Money
  refundsDueCount: number
  damagesUnpaid: Money
}

/**
 * One row of the Overview tab's Activity card — `GET /accommodation/audit`.
 *
 * `text` IS THE WHOLE SENTENCE AND THIS CLIENT NEVER COMPOSES IT. The server
 * fills the Bundle 85 templates from the labels each write site snapshotted
 * onto the row, so a bed or a student renamed later never rewrites history.
 * A key with no ruled sentence is not served at all — the server drops the row
 * and counts it as `audit.template_missing` — which is why a page can come
 * back shorter than `perPage` while `meta.total` still counts every row the
 * scope matched.
 *
 * `role` IS THE SECOND LINE'S WORD, not the actor's name: "Hall office",
 * "Registry", "Student" or "Automatic". It is null for an actor whose grants
 * match none of the four — the bursary, who records a refund and has no ruled
 * word — and a null role drops the word rather than hiding the row, because a
 * row is never hidden for a missing slot.
 *
 * `old_values` and `new_values` are NOT served: a money action names the
 * amount of the event inside its own sentence, and no diff is drawn anywhere.
 */
export type AuditRow = {
  id: number
  action: string
  actionLabel: string
  /** The ruled sentence, rendered server-side. Drawn exactly as sent. */
  text: string
  entityType: string
  entityId: number | null
  /** Redundant beside `text`, which already names the actor. Not drawn. */
  actor: { id: number | null; name: string }
  /** One of "Hall office" / "Registry" / "Student" / "Automatic", or null. */
  role: string | null
  at: string | null
}

export type CycleOverview = {
  cycle: CycleRow
  beds: {
    total: number
    occupied: number
    reserved: number
    vacant: number
    blocked: number
  }
  applications: {
    live: number
    claimsToReview: number
    byStatus: Record<string, number>
  }
  money: {
    collected: Money
    collectedGross: Money
    refunded: Money
    refundsDueCount: number
    refundsDue: Money
  }
  todo: {
    claimsToReview: number
    pendingRequests: number
    urgentUnassignedRepairs: number
    refundsDue: number
    disputedConditionReports: number
  }
}

/**
 * The allocation plan's `summary` — the only half this client reads.
 *
 * `decisions` is the API's own "one unbounded response in this slice": the
 * whole pool, thousands of rows at a real university, to fill a confirm
 * dialog that quotes five totals. It is deliberately not typed here, so
 * nothing can render it by accident.
 */
export type AllocationSummary = {
  pool: number
  offers: number
  waitlisted: Record<string, number>
  by_hall: Record<string, number>
  ineligible: number
  roommate_pairings: number
  unreviewed_claims: number
  method: string
  seed: number
}

export type DamagePrice = { item: string; amount: Money }

/**
 * THE WRITE SHAPE of `PUT /cycles/{cycle}`, which is not the read shape.
 *
 * THE FIVE DATES ARE `present`: each key must be sent even when its value is
 * null, so this type requires all five rather than making them optional.
 *
 * `fees` IS KEYED BY ROOM TYPE AND IT REPLACES. A room type left out of the
 * map is DELETED from the cycle, and the amount is kobo with a `min:1` floor —
 * the API reads a fee of `<= 0` as "not priced", so a price is cleared by
 * omitting its key and never by sending a zero.
 */
export type SaveCycleSettings = {
  appOpenAt: string | null
  appCloseAt: string | null
  allocDate: string | null
  checkinFrom: string | null
  checkinTo: string | null
  offerHours: number
  method: string
  eligibleLevels: Record<string, boolean>
  priorityGroups: Record<string, boolean>
  fees: Record<string, { amountMinor: number; feeTypeId: number | null }>
}

type Wrapped<T> = { data: T }
type Paged<T, M = PageMeta> = { data: T; meta: M }

export const accommodationApi = {
  cycles: () =>
    apiClient
      .get<Wrapped<CycleRow[]>>(`${ROOT}/cycles`, AUTH)
      .then((r) => r.data ?? []),

  /** The cycle AND its fee map — the Cycle & settings tab's whole read. */
  cycle: (cycleId: number) =>
    apiClient
      .get<Wrapped<CycleWithFees>>(`${ROOT}/cycles/${cycleId}`, AUTH)
      .then((r) => r.data),

  /** The six tiles, the tracker position and every "Needs you" count — one read. */
  overview: (cycleId: number) =>
    apiClient
      .get<Wrapped<CycleOverview>>(`${ROOT}/cycles/${cycleId}/overview`, AUTH)
      .then((r) => r.data),

  halls: () =>
    apiClient
      .get<Wrapped<HallWithBeds[]>>(`${ROOT}/halls`, AUTH)
      .then((r) => r.data ?? []),

  /** A floor IS the page: filtered server-side and not paged. */
  rooms: (hallId: number, block: string, floor: number) =>
    apiClient
      .get<
        Wrapped<{ hall: HallRow; rooms: RoomRow[] }>
      >(`${ROOT}/halls/${hallId}/rooms`, { ...AUTH, params: { block, floor } })
      .then((r) => r.data),

  bed: (bedId: number) =>
    apiClient
      .get<Wrapped<BedDetail>>(`${ROOT}/beds/${bedId}`, AUTH)
      .then((r) => r.data),

  applications: (
    cycleId: number,
    query: {
      group?: string
      gender?: string
      search?: string
      perPage: number
      page?: number
    }
  ) =>
    apiClient.get<Paged<ApplicationRow[]>>(
      `${ROOT}/cycles/${cycleId}/applications`,
      { ...AUTH, params: query }
    ),

  application: (applicationId: number) =>
    apiClient
      .get<
        Wrapped<ApplicationDetail>
      >(`${ROOT}/applications/${applicationId}`, AUTH)
      .then((r) => r.data),

  waitlist: (cycleId: number) =>
    apiClient
      .get<
        Wrapped<ApplicationRow[]>
      >(`${ROOT}/cycles/${cycleId}/waitlist`, AUTH)
      .then((r) => r.data ?? []),

  residents: (query: {
    state?: string
    search?: string
    perPage: number
    page?: number
  }) =>
    apiClient.get<Paged<ResidentRow[]>>(`${ROOT}/residents`, {
      ...AUTH,
      params: query,
    }),

  damagePrices: () =>
    apiClient
      .get<Wrapped<DamagePrice[]>>(`${ROOT}/damage-prices`, AUTH)
      .then((r) => r.data ?? []),

  maintenance: (query: {
    group?: string
    hallId?: number
    perPage: number
    page?: number
  }) =>
    apiClient.get<Paged<MaintenanceRow[]>>(`${ROOT}/maintenance`, {
      ...AUTH,
      params: query,
    }),

  requests: (query: {
    status?: string
    kind?: string
    perPage: number
    page?: number
  }) =>
    apiClient.get<Paged<ResidentRequestRow[]>>(`${ROOT}/requests`, {
      ...AUTH,
      params: query,
    }),

  charges: (
    cycleId: number,
    query: { kind?: string; status?: string; perPage: number; page?: number }
  ) =>
    apiClient.get<Paged<ChargeRow[], ChargeMeta>>(
      `${ROOT}/cycles/${cycleId}/charges`,
      { ...AUTH, params: query }
    ),

  /**
   * The Overview tab's Activity card — this module's own trail, newest first.
   *
   * Scoped server-side to a published list of the module's eight entity types,
   * so "every change" is all eight interleaved in one page rather than the
   * newest of each kind merged here.
   */
  audit: (query: { perPage: number; page?: number }) =>
    apiClient.get<Paged<AuditRow[]>>(`${ROOT}/audit`, {
      ...AUTH,
      params: query,
    }),

  /** Gated on `accommodation.manage`, not `.read`. `summary` only. */
  allocationPlan: (cycleId: number) =>
    apiClient
      .get<
        Wrapped<{ cycle: CycleRow; summary: AllocationSummary }>
      >(`${ROOT}/cycles/${cycleId}/allocation/plan`, AUTH)
      .then((r) => r.data),

  // ---- writes -------------------------------------------------------------

  closeApplications: (cycleId: number) =>
    apiClient.post<Wrapped<CycleRow>>(
      `${ROOT}/cycles/${cycleId}/close`,
      {},
      AUTH
    ),

  reopenApplications: (cycleId: number) =>
    apiClient.post<Wrapped<CycleRow>>(
      `${ROOT}/cycles/${cycleId}/reopen`,
      {},
      AUTH
    ),

  openCheckIn: (cycleId: number) =>
    apiClient.post<Wrapped<CycleRow>>(
      `${ROOT}/cycles/${cycleId}/open-check-in`,
      {},
      AUTH
    ),

  endCheckIn: (cycleId: number) =>
    apiClient.post<Wrapped<CycleRow>>(
      `${ROOT}/cycles/${cycleId}/end-check-in`,
      {},
      AUTH
    ),

  runAllocation: (cycleId: number) =>
    apiClient.post<Wrapped<{ summary: AllocationSummary }>>(
      `${ROOT}/cycles/${cycleId}/allocation/run`,
      {},
      AUTH
    ),

  closeHall: (hallId: number) =>
    apiClient.post<Wrapped<HallRow>>(`${ROOT}/halls/${hallId}/close`, {}, AUTH),

  reopenHall: (hallId: number) =>
    apiClient.post<Wrapped<HallRow>>(
      `${ROOT}/halls/${hallId}/reopen`,
      {},
      AUTH
    ),

  /** The one write with no cascade, so it takes no cycle. */
  blockBed: (bedId: number, reason: string) =>
    apiClient.post<Wrapped<BedRow>>(
      `${ROOT}/beds/${bedId}/block`,
      { reason },
      AUTH
    ),

  /** Takes the cycle, because freeing a bed may auto-offer it. */
  unblockBed: (cycleId: number, bedId: number) =>
    apiClient.post<Wrapped<BedRow>>(
      `${ROOT}/cycles/${cycleId}/beds/${bedId}/unblock`,
      {},
      AUTH
    ),

  /**
   * "Send offer" from the by-hand dialog.
   *
   * `bedId` and `hallId` PROHIBIT each other (AllocateByHandRequest): with a
   * hall, the first vacant bed in it is taken.
   */
  allocateByHand: (
    cycleId: number,
    applicationId: number,
    body: { bedId: number; reason: string } | { hallId: number; reason: string }
  ) =>
    apiClient.post<Wrapped<ApplicationRow>>(
      `${ROOT}/cycles/${cycleId}/applications/${applicationId}/allocate`,
      body,
      AUTH
    ),

  revokeOffer: (applicationId: number, reason: string) =>
    apiClient.post<Wrapped<ApplicationRow>>(
      `${ROOT}/applications/${applicationId}/revoke-offer`,
      { reason },
      AUTH
    ),

  checkIn: (
    applicationId: number,
    body: {
      idSeen: boolean
      receiptSeen: boolean
      keyNumber: string
      notes?: string
    }
  ) =>
    apiClient.post<Wrapped<unknown>>(
      `${ROOT}/applications/${applicationId}/check-in`,
      body,
      AUTH
    ),

  checkOut: (
    cycleId: number,
    bedId: number,
    body: { damagedItems: string[]; requestId?: number }
  ) =>
    apiClient.post<Wrapped<unknown>>(
      `${ROOT}/cycles/${cycleId}/beds/${bedId}/check-out`,
      body,
      AUTH
    ),

  approveRoomChange: (cycleId: number, requestId: number) =>
    apiClient.post<Wrapped<ResidentRequestRow>>(
      `${ROOT}/cycles/${cycleId}/requests/${requestId}/approve-room-change`,
      {},
      AUTH
    ),

  /**
   * "Inspect & check out" — WRITES NOTHING.
   *
   * It hands back the bed to inspect so the check-out modal can open and
   * discover a stale request. Deliberately not called "approve".
   */
  requestInspection: (requestId: number) =>
    apiClient.post<Wrapped<{ bed: { id: number; label: string } | null }>>(
      `${ROOT}/requests/${requestId}/inspection`,
      {},
      AUTH
    ),

  declineRequest: (requestId: number, reason: string) =>
    apiClient.post<Wrapped<ResidentRequestRow>>(
      `${ROOT}/requests/${requestId}/decline`,
      { reason },
      AUTH
    ),

  assignRepair: (maintenanceId: number, assignee: string) =>
    apiClient.post<Wrapped<MaintenanceRow>>(
      `${ROOT}/maintenance/${maintenanceId}/assign`,
      { assignee },
      AUTH
    ),

  startRepair: (maintenanceId: number) =>
    apiClient.post<Wrapped<MaintenanceRow>>(
      `${ROOT}/maintenance/${maintenanceId}/start`,
      {},
      AUTH
    ),

  resolveRepair: (maintenanceId: number, fixNote: string) =>
    apiClient.post<Wrapped<MaintenanceRow>>(
      `${ROOT}/maintenance/${maintenanceId}/resolve`,
      { fixNote },
      AUTH
    ),

  /** REFUND_DUE → REFUNDED is one-way; a second POST is idempotent-success. */
  markRefundPaid: (chargeId: number) =>
    apiClient.post<Wrapped<ChargeRow>>(
      `${ROOT}/charges/${chargeId}/refund-paid`,
      {},
      AUTH
    ),

  /**
   * The Cycle & settings save.
   *
   * IT ANSWERS WITH THE SAVED CYCLE, fee map and all, through the same
   * presenter `GET /cycles/{cycle}` uses — and that answer is the only thing
   * that knows what the replace did, because a room type the body left out is
   * gone from it.
   */
  saveSettings: (cycleId: number, body: SaveCycleSettings) =>
    apiClient.put<Wrapped<CycleWithFees>>(
      `${ROOT}/cycles/${cycleId}`,
      body,
      AUTH
    ),
}

export const accommodationKeys = {
  all: ["accommodation"] as const,
  cycles: () => ["accommodation", "cycles"] as const,
  cycle: (cycleId: number) => ["accommodation", "cycle", cycleId] as const,
  overview: (cycleId: number) =>
    ["accommodation", "overview", cycleId] as const,
  halls: () => ["accommodation", "halls"] as const,
  rooms: (hallId: number, block: string, floor: number) =>
    ["accommodation", "rooms", hallId, block, floor] as const,
  bed: (bedId: number) => ["accommodation", "bed", bedId] as const,
  applications: (cycleId: number, query: Record<string, unknown>) =>
    ["accommodation", "applications", cycleId, query] as const,
  application: (applicationId: number) =>
    ["accommodation", "application", applicationId] as const,
  residents: (query: Record<string, unknown>) =>
    ["accommodation", "residents", query] as const,
  damagePrices: () => ["accommodation", "damage-prices"] as const,
  maintenance: (query: Record<string, unknown>) =>
    ["accommodation", "maintenance", query] as const,
  requests: (query: Record<string, unknown>) =>
    ["accommodation", "requests", query] as const,
  charges: (cycleId: number, query: Record<string, unknown>) =>
    ["accommodation", "charges", cycleId, query] as const,
  audit: (query: Record<string, unknown>) =>
    ["accommodation", "audit", query] as const,
  allocationPlan: (cycleId: number) =>
    ["accommodation", "allocation-plan", cycleId] as const,
}

export const accommodationQueryOptions = {
  cycles: () => ({
    queryKey: accommodationKeys.cycles(),
    queryFn: () => accommodationApi.cycles(),
  }),
  /** The read with the fee map on it — see `CycleWithFees`. */
  cycle: (cycleId: number) => ({
    queryKey: accommodationKeys.cycle(cycleId),
    queryFn: () => accommodationApi.cycle(cycleId),
  }),
  overview: (cycleId: number) => ({
    queryKey: accommodationKeys.overview(cycleId),
    queryFn: () => accommodationApi.overview(cycleId),
  }),
  halls: () => ({
    queryKey: accommodationKeys.halls(),
    queryFn: () => accommodationApi.halls(),
  }),
  rooms: (hallId: number, block: string, floor: number) => ({
    queryKey: accommodationKeys.rooms(hallId, block, floor),
    queryFn: () => accommodationApi.rooms(hallId, block, floor),
  }),
  bed: (bedId: number) => ({
    queryKey: accommodationKeys.bed(bedId),
    queryFn: () => accommodationApi.bed(bedId),
  }),
  applications: (
    cycleId: number,
    query: {
      group?: string
      gender?: string
      search?: string
      perPage: number
      page?: number
    }
  ) => ({
    queryKey: accommodationKeys.applications(cycleId, query),
    queryFn: () => accommodationApi.applications(cycleId, query),
  }),
  application: (applicationId: number) => ({
    queryKey: accommodationKeys.application(applicationId),
    queryFn: () => accommodationApi.application(applicationId),
  }),
  residents: (query: {
    state?: string
    search?: string
    perPage: number
    page?: number
  }) => ({
    queryKey: accommodationKeys.residents(query),
    queryFn: () => accommodationApi.residents(query),
  }),
  damagePrices: () => ({
    queryKey: accommodationKeys.damagePrices(),
    queryFn: () => accommodationApi.damagePrices(),
  }),
  maintenance: (query: { group?: string; perPage: number; page?: number }) => ({
    queryKey: accommodationKeys.maintenance(query),
    queryFn: () => accommodationApi.maintenance(query),
  }),
  requests: (query: { status?: string; perPage: number; page?: number }) => ({
    queryKey: accommodationKeys.requests(query),
    queryFn: () => accommodationApi.requests(query),
  }),
  charges: (cycleId: number, query: { perPage: number; page?: number }) => ({
    queryKey: accommodationKeys.charges(cycleId, query),
    queryFn: () => accommodationApi.charges(cycleId, query),
  }),
  audit: (query: { perPage: number; page?: number }) => ({
    queryKey: accommodationKeys.audit(query),
    queryFn: () => accommodationApi.audit(query),
  }),
  allocationPlan: (cycleId: number) => ({
    queryKey: accommodationKeys.allocationPlan(cycleId),
    queryFn: () => accommodationApi.allocationPlan(cycleId),
  }),
}
