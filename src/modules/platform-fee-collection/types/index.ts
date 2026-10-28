/**
 * HOW A SCHOOL COLLECTS ITS FEES — the Fee collection screen's console half,
 * as data (`qhub_handoff/b137/Fee Collection.dc.html`, B137).
 *
 * ===================================================================
 * EVERY LABEL BELOW IS DESIGN'S, LIFTED AND NOT AUTHORED
 * ===================================================================
 * `MODE_LABELS` is the canvas's own `modes` array (:137), which pairs each
 * stored key with the sentence drawn on its chip. `WAY_TO_PAY_LABELS` and
 * `ACCESS_WAY_LABELS` are `QVCollect.METHODS` and `QVCollect.ACCESS`
 * (`collection.js:7-8`), which the canvas renders through `ch(Q.METHODS[k])`
 * and `ch(Q.ACCESS[k])` — so the label for a key is drawn there and nowhere
 * else. The middle dots are U+00B7, as drawn; nothing here is a wording,
 * casing or punctuation decision of this file's, and the project disciplines
 * forbid it making one.
 *
 * The same reasoning `platform-websites/types` records for `THEMES` and
 * `SECTION_TYPES`: the wire carries the KEYS, the canvas carries the human
 * sentences, and the frontend is where the two meet.
 *
 * ===================================================================
 * THE SERVER IS STILL THE AUTHORITY ON WHAT EXISTS
 * ===================================================================
 * `GET …/fee-collection` answers `modes`, `accessWays` and `allWaysToPay` as
 * lists, so a surface draws THOSE and looks its label up here. A key the
 * server grows that this file has no label for is a design gap and not a
 * default to invent — which is why the three maps are keyed by the union and
 * not by `string`: a mode added server-side reddens the typecheck here rather
 * than drawing a blank chip in production.
 *
 * ===================================================================
 * MONEY IS MINOR UNITS ON THE WIRE AND NAIRA ON THE CANVAS
 * ===================================================================
 * `accessRateMinor` is kobo (`school_collection_settings.access_rate_minor`,
 * defaulting to 750000 = ₦7,500). The canvas's own state seeds `rate: 7500`
 * and prints it through `N()` — i.e. it holds NAIRA — so the conversion is
 * real and belongs to the surface that renders the field, never to a raw
 * print of this number.
 */

/**
 * `CollectionModes::ALL` — who holds the money. One setting per school, not
 * per fee and not per student.
 *
 * In this order, because it is the order drawn and the order the enum column
 * declares.
 */
export const COLLECTION_MODES = ["qverse", "manual", "api"] as const

export type CollectionMode = (typeof COLLECTION_MODES)[number]

/** `CollectionModes::ACCESS_WAYS` — how Qverse's own access fee is paid. */
export const ACCESS_WAYS = ["invoice", "online"] as const

export type AccessWay = (typeof ACCESS_WAYS)[number]

/**
 * `CollectionModes::WAYS_TO_PAY` — how a student may pay at the bursary.
 *
 * A SET, and the server stores it in exactly this order however it is sent
 * (the controller filters `WAYS_TO_PAY` by what arrived), so a client diffing
 * what it sent against what came back must compare sets, never sequences.
 */
export const WAYS_TO_PAY = ["transfer", "cash", "pos"] as const

export type WayToPay = (typeof WAYS_TO_PAY)[number]

/** The canvas's `modes` array (:137) — key and drawn sentence, both lifted. */
export const MODE_LABELS = {
  qverse: "Qverse collects online",
  manual: "School collects · uploads a paid list",
  api: "School collects · payment API",
} as const satisfies Record<CollectionMode, string>

/** `QVCollect.METHODS` (`collection.js:7`). */
export const WAY_TO_PAY_LABELS = {
  transfer: "Bank transfer",
  cash: "Cash at the bursary",
  pos: "POS at the bursary",
} as const satisfies Record<WayToPay, string>

/** `QVCollect.ACCESS` (`collection.js:8`). */
export const ACCESS_WAY_LABELS = {
  invoice: "The school pays Qverse an invoice",
  online: "Students pay the access fee to Qverse online",
} as const satisfies Record<AccessWay, string>

/**
 * The school's own bursary account — `asJson()`'s `bank` object.
 *
 * ALL THREE ARE NULLABLE, and that is not an oversight in the schema: a
 * school on `qverse` has no account to name, so the columns start empty and
 * it is the MODE that requires them (`PlatformTenantFeeCollectionController`,
 * :49-58). A surface must therefore be able to draw this card with nothing in
 * it.
 */
export interface FeeCollectionBank {
  name: string | null
  accountNumber: string | null
  accountName: string | null
}

/**
 * `GET /platform/tenants/{tenant}/fee-collection` — the whole body of
 * `asJson()` (:273-295), unwrapped from its `{ data }` envelope.
 *
 * `schoolCollects` is the server's own answer to "does the money reach the
 * school", asked as `mode !== 'qverse'` so a fourth mode is school-collected
 * until somebody says otherwise. A surface reads the boolean rather than
 * re-deriving it, because the cost of the two mistakes is not symmetric:
 * treating school money as Qverse's puts it on a remittance statement Qverse
 * then pays out.
 *
 * `waysToPay` IS NEVER EMPTY — `SchoolCollectionSettings::waysToPay()` falls
 * back to `transfer` so a reader always has something to render — while an
 * explicitly empty set is what the PUT refuses. So the read cannot be used to
 * tell "nothing chosen" from "transfer chosen", and nothing should try.
 *
 * `setAt` is an ISO 8601 instant, null until a human has chosen. It is never
 * formatted anywhere but through `src/lib/datetime.ts`.
 */
export interface FeeCollection {
  mode: CollectionMode
  /** `CollectionModes::ALL`, echoed so the surface draws the server's list. */
  modes: ReadonlyArray<CollectionMode>
  schoolCollects: boolean

  accessVia: AccessWay
  /** `CollectionModes::ACCESS_WAYS`, echoed. */
  accessWays: ReadonlyArray<AccessWay>
  /** Kobo, per registered student per session. Never rendered raw. */
  accessRateMinor: number

  bank: FeeCollectionBank

  /** The stored set, read canonically — and never empty. See above. */
  waysToPay: ReadonlyArray<WayToPay>
  /** `CollectionModes::WAYS_TO_PAY`, echoed. */
  allWaysToPay: ReadonlyArray<WayToPay>

  /** ISO 8601, or null while no human has chosen. */
  setAt: string | null

  /**
   * The console's spelling of whoever chose the mode, or null when nobody has
   * — B139 §6a item 4's "{name}".
   *
   * COMPOSED SERVER-SIDE, not a column: `platform_users` holds `first_name`
   * and `last_name`, both nullable, and `PlatformPersonName` is the one rule
   * every platform surface composes "T. Banda" by. A client that composed its
   * own would be a fourth spelling of the same colleague.
   */
  setBy: string | null

  /**
   * The most Qverse may invoice per registered student per session, in kobo —
   * the bound `accessRateMinor`'s own rule enforces, echoed so the refusal can
   * quote it.
   *
   * ON THE WIRE AND NOT A CONSTANT HERE, because §6a item 3 says the refusal
   * names the SERVER's ceiling, not the canvas's ₦10,000. A client copy would
   * name one figure while the server refused at another, and the operator
   * would be told the wrong one.
   */
  accessRateCeilingMinor: number
}

/**
 * `PUT /platform/tenants/{tenant}/fee-collection` — the request body.
 *
 * EVERY KEY IS OPTIONAL because every rule on the server is `sometimes`, and
 * that is what the drawn screen needs: the canvas writes on each click
 * (`act()`, :137) rather than behind a save button, so a chip sends one key
 * and a bank field sends one key. A client that composed the whole object
 * each time would resend values nobody touched.
 *
 * THE THREE BANK FIELDS ARE NULLABLE — `sometimes|nullable` — so clearing one
 * is sendable. The refusals that then apply are asked of the SETTLED state
 * (the mode and the account as the request leaves them), which is why
 * clearing an account while switching to `manual` in one call is refused.
 */
export interface FeeCollectionUpdate {
  mode?: CollectionMode
  accessVia?: AccessWay
  /** Kobo. Integer, 0 to 100000000 (₦1,000,000). */
  accessRateMinor?: number
  bankName?: string | null
  bankAccountNumber?: string | null
  bankAccountName?: string | null
  waysToPay?: ReadonlyArray<WayToPay>
}
