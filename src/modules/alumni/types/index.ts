/**
 * The alumni office console's wire types — B219 §22/§23.
 *
 * ===================================================================
 * THERE ARE NO BRUNO FILES FOR THIS MODULE
 * ===================================================================
 * CONVENTIONS.md §13 names `bruno/<module>/*.bru` as a module's contract, and
 * the hostel service's own header says so. No such directory exists in this
 * repository at all — not for alumni and not for hostel, whose header outlived
 * the files it cites.
 *
 * So these types are written against the routes themselves, each named in the
 * comment above its group, as `php artisan route:list` registers them in
 * qhub_backend_api. Where that server wraps a response in `{ data: ... }`, the
 * service unwraps it; the shapes below are what is INSIDE that envelope.
 */

/** A request's state, as the registry moves it along. */
export type AlumniRequestStatus =
  | "PENDING"
  | "WITH_REGISTRY"
  | "READY"
  | "SENT"
  | "COLLECTED"

/** An event's state. A DRAFT is invisible to graduates. */
export type AlumniEventStatus = "DRAFT" | "PUBLISHED" | "CANCELLED"

/** Where an event happens. */
export type AlumniEventLocationKind = "IN_PERSON" | "ONLINE"

// ── GET /alumni/request-queue ──────────────────────────────────────────────
//
// NOT `GET /alumni/requests`, which is the GRADUATE's own read and is mounted
// first on the same prefix. An office call to that path lands in the member
// handler and serves one officer their own orders.

export interface AlumniOfficeRequestRow {
  id: number
  kind: string
  kindLabel: string

  /**
   * ONE LINE, ALREADY COMPOSED — the member's directory card line, name and
   * matric together. The server composes it because the same line is drawn in
   * three places; splitting it here would be the console re-deciding how a
   * graduate is named.
   */
  who: string

  /**
   * Already reads "Collect in person at the registry" for a collected paper,
   * so the console prints it as it stands.
   */
  destination: string
  collectInPerson: boolean
  fee: string
  status: AlumniRequestStatus

  /**
   * The OFFICE's badge — "READY TO COLLECT" where the member reads "Ready to
   * collect at the registry". Two label maps on one column, because the
   * registry and the graduate are told different things about the same state.
   */
  statusBadge: string

  /** The verb this row can take next, or null when it is finished. */
  nextStep: AlumniRequestStatus | null
  nextStepLabel: string | null
  at: string | null
}

// ── GET /alumni/event-list, and the composer's writes ───────────────────────
//
// `/event-list` for the same reason: `GET /alumni/events` belongs to the
// member's read.

export interface AlumniEventRefundRow {
  id: number
  name: string
  amount: number
  /** How they paid, when the payment record says. */
  how: string | null
  done: boolean
}

export interface AlumniOfficeEventRow {
  id: number
  title: string
  startsAt: string | null
  endsAt: string | null
  locationKind: AlumniEventLocationKind
  venue: string
  link: string | null
  description: string | null
  capacity: number | null
  price: number
  memberPrice: number | null
  status: AlumniEventStatus
  going: number

  /**
   * Both the flag and the count.
   *
   * The console needs the flag to decide whether to draw a price field at all,
   * and the count to print "Locked: {n} tickets sold." beside the figure it
   * draws instead.
   */
  priceLocked: boolean
  ticketsSold: number

  /** How many refunds are still owed — drives the cancelled row's pill. */
  refundsToMake: number
  refunds: AlumniEventRefundRow[]
}

export interface AlumniOfficeEventCard {
  upcoming: AlumniOfficeEventRow[]
  past: AlumniOfficeEventRow[]
  cancelled: AlumniOfficeEventRow[]
}

// ── GET/PUT /alumni/settings ───────────────────────────────────────────────

export interface AlumniTierRow {
  slug: string
  name: string
  price: string
  period: string
  open: boolean
  holders: number
  /** "1 member" / "0 members" — the server composes the plural. */
  holdersLine: string
  /** "taking new members" / "closed to new members". */
  state: string
  aria: string
}

export interface AlumniRequestFeeCard {
  transcript: number
  certificate: number

  /**
   * THE FLOOR IS SERVED, NOT HARD-CODED HERE. The refusal sentence names it
   * ("Each fee has to be at least ₦500.") and so does the field's hint; a
   * console carrying its own copy of 500 would disagree with the server the
   * day the floor moves, and would disagree silently.
   */
  floor: number
}

export interface AlumniDirectoryOption {
  value: string
  label: string
  selected: boolean
}

export interface AlumniDirectoryDefaultCard {
  value: string
  options: AlumniDirectoryOption[]
}

export interface AlumniOfficeSettings {
  /** An object, not a string: the current value AND every option with its label. */
  directoryDefault: AlumniDirectoryDefaultCard
  requestFees: AlumniRequestFeeCard
  tiers: AlumniTierRow[]
}

/**
 * A refusal from the composer.
 *
 * `field` IS WHAT MAKES IT USABLE. The nine sentences are each painted beside
 * their own box, and the code alone cannot tell the console where — which is
 * why the server sends the field rather than leaving the client to match on
 * the words.
 */
export interface AlumniRefusal {
  code: string
  message: string
  field: string | null
}
