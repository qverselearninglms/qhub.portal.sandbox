/**
 * HANDOUT SALES, EVERY SCHOOL — B210 §4's console.
 *
 * Money crosses the wire in KOBO (`*_minor`), as it does everywhere in this
 * estate's handout module, and the share is in BASIS POINTS. §4's sentences
 * are assembled on this side, so the server sends figures and this side owns
 * every word the operator reads.
 */

export type HandoutRunRow = {
  tenant_id: number
  school: string
  lecturer: string
  /** "GTBank ···6789", or null when the lecturer has given no account yet. */
  account: string | null
  /** Whether the bank says the account name matches; null with no account. */
  name_matches: boolean | null
  sales: number
  amount_minor: number
  /** Held means unverified or absent account: listed, but not paid. */
  held: boolean
}

export type HandoutRun = {
  /** ISO date of the pay day this run is for. */
  pay_day: string
  /** §4's cycle line, e.g. "25 Dec – 24 Jan". */
  covers: string
  may_be_paid: boolean
  payable_minor: number
  rows: HandoutRunRow[]
}

export type HandoutKpis = {
  month_gross_minor: number
  month_sales: number
  month_schools: number
  month_qverse_minor: number
  held_minor: number
  held_lecturers: number
}

export type HandoutSchoolRow = {
  tenant_id: number
  school: string
  sales: number
  lecturers: number
  gross_minor: number
  qverse_minor: number
  lecturer_minor: number
  owed_minor: number
}

export type HandoutPayDaySetting = {
  day: number
  /** False when nobody has chosen a day and the estate is on its default. */
  saved: boolean
  /** The next three pay days, as ISO dates. */
  next: string[]
  covers: string
}

export type HandoutShareRateRow = {
  rate_bps: number
  effective_from: string | null
  set_by: string | null
}

export type HandoutShareRate = {
  /** Null when no rate has ever been set — not the same as zero percent. */
  rate_bps: number | null
  history: HandoutShareRateRow[]
}

export type HandoutAccountToVerify = {
  id: number
  lecturer: string
  account: string
  name_matches: boolean
  /** Null when the lecturer added it themselves: anyone here may check it. */
  added_by_platform_user_id: number | null
}

export type HandoutSalesBlock = {
  kpis: HandoutKpis
  schools: HandoutSchoolRow[]
  run: HandoutRun
  pay_day: HandoutPayDaySetting
  share_rate: HandoutShareRate
  verification_queue: HandoutAccountToVerify[]
}
