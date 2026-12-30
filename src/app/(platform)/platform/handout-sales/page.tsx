"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"

import { errorMessage } from "@/lib/api-error"
import { fmtDay, fmtDayYear } from "@/lib/datetime"
import { naira } from "@/modules/institutions/drawer/feeContractMoney"
import {
  useHandoutSales,
  useMarkPayDayPaid,
  useSavePayDay,
  useSaveShareRate,
  useVerifyPayoutAccount,
} from "@/modules/platform-handouts/hooks/use-platform-handouts"
import { platformHandoutsService } from "@/modules/platform-handouts/services/platform-handouts.service"
import type {
  HandoutAccountToVerify,
  HandoutRunRow,
  HandoutSalesBlock,
} from "@/modules/platform-handouts/types"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"

/**
 * HANDOUT SALES, EVERY SCHOOL — B210 §4, from `b210/Handout Sales.dc.html`.
 *
 * The canvas draws three views behind a `?view=` switch; this is the console
 * one (`vCon`), lifted whole. Its layout note is the canvas's own: "the pay
 * day run is the work, so it leads; the two settings sit beside it".
 *
 * ===================================================================
 * WHAT THIS SCREEN REPLACES
 * ===================================================================
 * Everything underneath it already shipped as `handouts:pay-day`, a command
 * whose docblock says why: "§4 draws this as an admin screen with a run
 * table, a bank file and a 'Mark ₦{total} paid' button. That screen is
 * Design's to draw and is not built here." Until this page, paying a lecturer
 * meant an SSH session on the production box.
 *
 * ===================================================================
 * MONEY IS KOBO ON THE WIRE AND `naira()` ON THE SCREEN
 * ===================================================================
 * The canvas's own `N()` is `"₦" + Math.round(n).toLocaleString("en-NG")`
 * over figures it seeds in whole naira. `naira()` draws the same grouped
 * figure for a whole amount and adds the kobo when there is any, which the
 * canvas's round would have dropped — on a column of real money that is the
 * difference between a total an operator can reconcile against a bank
 * statement and one they cannot. It also avoids the locale call, which groups
 * differently depending on who opened the console.
 *
 * ===================================================================
 * TWO FIGURES THAT DIFFER IS THE RULING'S OWN SHAPE
 * ===================================================================
 * The run's rows sum to more than its payable total whenever anything is
 * held, because §4 leaves held money "out of the total and the bank file".
 * That is not a defect to reconcile away; the foot line names the difference
 * out loud.
 */
export default function PlatformHandoutSalesPage() {
  const { data, isPending, isError, error } = useHandoutSales()

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ minWidth: 0 }}>
        <div
          style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}
        >
          Handout sales
        </div>
        <div style={{ fontSize: 13, color: "var(--txt3)", marginTop: 2 }}>
          What lecturers sold across every school, what Qverse kept, and the pay
          day that settles it.
        </div>
      </div>

      {isPending ? (
        <Card>
          <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            Loading handout sales…
          </div>
        </Card>
      ) : isError ? (
        <Card>
          <div role="alert" style={{ fontSize: 12.5, color: "var(--neg)" }}>
            {errorMessage(error, "Handout sales could not be loaded.")}
          </div>
        </Card>
      ) : (
        <Console block={data} />
      )}
    </div>
  )
}

function Console({ block }: { block: HandoutSalesBlock }) {
  const { kpis, run, pay_day: payDay, share_rate: shareRate } = block

  const heldCount = run.rows.filter((r) => r.held).length
  const payableCount = run.rows.length - heldCount

  return (
    <>
      {/* ---- §4's four figures ---- */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0,1fr))",
          gap: 14,
        }}
      >
        <Stat
          k="Sales this month"
          v={naira(kpis.month_gross_minor)}
          s={`${kpis.month_sales} handout${kpis.month_sales === 1 ? "" : "s"} · ${kpis.month_schools} school${kpis.month_schools === 1 ? "" : "s"}`}
        />
        <Stat
          k="Qverse's share"
          v={naira(kpis.month_qverse_minor)}
          s="at the rate each sale was made"
        />
        <Stat
          k="Held for lecturers"
          v={naira(kpis.held_minor)}
          s="owed, not yet paid out"
        />
        <Stat
          k="Next pay day"
          v={fmtDay(payDay.next[0] ?? run.pay_day)}
          s={
            run.may_be_paid
              ? "today · pay everyone"
              : `monthly on the ${ordinal(payDay.day)}`
          }
        />
      </div>

      {/* B210 layout: the pay day run is the work, so it leads; the two
          settings sit beside it */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.75fr) minmax(300px, 1fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        <div
          style={{
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <PayDayRun
            block={block}
            heldCount={heldCount}
            payableCount={payableCount}
          />
          <AccountsToVerify queue={block.verification_queue} />
        </div>

        <div
          style={{
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <PayDaySetting setting={payDay} />
          <ShareRate rate={shareRate} />
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ §4 run */

function PayDayRun({
  block,
  heldCount,
  payableCount,
}: {
  block: HandoutSalesBlock
  heldCount: number
  payableCount: number
}) {
  const confirm = useConfirm()
  const markPaid = useMarkPayDayPaid()
  const [downloading, setDownloading] = useState(false)
  const { run, pay_day: payDay } = block

  const ready = run.may_be_paid
  const dayBefore = useMemo(() => dayBeforeIso(run.pay_day), [run.pay_day])
  const nextPayDay = payDay.next[1] ?? payDay.next[0] ?? run.pay_day

  async function onBankFile() {
    setDownloading(true)
    try {
      const blob = await platformHandoutsService.bankFile()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "handout-payday.csv"
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error("The bank file could not be downloaded.")
    } finally {
      setDownloading(false)
    }
  }

  async function onMarkPaid() {
    /*
     * §4's confirmation, verbatim. The held sentence appears only when
     * something is actually held, exactly as the canvas conditions it — a
     * dialog that mentions held money when none is held teaches an operator
     * to stop reading it.
     */
    const ok = await confirm({
      title: `Mark ${payableCount} lecturer${payableCount === 1 ? "" : "s"} paid?`,
      body:
        `Do this after the bank transfers have gone through. Each lecturer sees ${fmtDay(run.pay_day)}'s pay as paid, with the reference. ` +
        (heldCount > 0
          ? "Held amounts stay owed and are paid on the next pay day once the account is verified. "
          : "") +
        `Sales from now on go to ${fmtDay(nextPayDay)}.`,
      label: `Mark ${naira(run.payable_minor)} paid`,
    })

    if (!ok) return

    markPaid.mutate(undefined, {
      onSuccess: () =>
        toast.success(`${fmtDay(run.pay_day)} pay day marked paid.`),
      onError: (e) =>
        toast.error(errorMessage(e, "The run could not be marked paid.")),
    })
  }

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>
            Pay day · {fmtDayYear(run.pay_day)}
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {ready
              ? `Sales up to the end of ${fmtDay(dayBefore)}. Pay everyone today.`
              : `Preview. Amounts keep growing until the end of ${fmtDay(dayBefore)}.`}
          </div>
        </div>
        <span
          className="mono"
          style={{
            marginLeft: "auto",
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "3px 9px",
            borderRadius: 999,
            color: ready ? "var(--warn)" : "var(--accent)",
            background: ready ? "var(--warn-bg)" : "var(--accent-soft)",
          }}
        >
          {ready ? "PAY TODAY" : "UPCOMING"}
        </span>
      </div>

      <div
        className="mono"
        style={{
          display: "grid",
          gridTemplateColumns: COLS,
          gap: 10,
          fontSize: 11,
          color: "var(--txt4)",
          letterSpacing: ".06em",
          padding: "12px 0 6px",
        }}
      >
        <span>LECTURER</span>
        <span>SCHOOL</span>
        <span>ACCOUNT</span>
        <span>AMOUNT</span>
        <span>STATUS</span>
      </div>

      {run.rows.map((r, i) => (
        <RunRow
          key={`${r.tenant_id}-${i}`}
          row={r}
          ready={ready}
          payDay={run.pay_day}
        />
      ))}

      {run.rows.length === 0 ? (
        <div
          style={{
            padding: "16px 0",
            textAlign: "center",
            fontSize: 12.5,
            color: "var(--txt3)",
          }}
        >
          Nobody is owed anything this cycle.
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 12,
          paddingTop: 12,
          borderTop: "1px solid var(--line)",
        }}
      >
        <span style={{ fontSize: 12.5, color: "var(--txt2)", flex: 1 }}>
          {payableCount} lecturer{payableCount === 1 ? "" : "s"} ·{" "}
          {naira(run.payable_minor)}
          {heldCount > 0
            ? ` · ${heldCount} held until their account is verified`
            : ""}
        </span>

        <button
          type="button"
          onClick={onBankFile}
          disabled={downloading}
          style={{
            border: "1px solid var(--line-strong)",
            background: "transparent",
            borderRadius: 10,
            padding: "8px 12px",
            fontSize: 12.5,
            cursor: downloading ? "default" : "pointer",
          }}
        >
          Bank file (CSV)
        </button>

        <button
          type="button"
          onClick={onMarkPaid}
          aria-disabled={!ready || markPaid.isPending}
          disabled={!ready || markPaid.isPending}
          style={{
            border: 0,
            background: ready ? "var(--accent)" : "var(--txt4)",
            color: "#fff",
            borderRadius: 10,
            padding: "9px 14px",
            fontSize: 13,
            fontWeight: 500,
            cursor: ready ? "pointer" : "default",
          }}
        >
          {ready
            ? `Mark ${naira(run.payable_minor)} paid`
            : `Pay on ${fmtDay(run.pay_day)}`}
        </button>
      </div>
    </Card>
  )
}

const COLS = "minmax(0,1.3fr) 70px minmax(0,1.2fr) 100px 80px"

function RunRow({
  row,
  ready,
  payDay,
}: {
  row: HandoutRunRow
  ready: boolean
  payDay: string
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: COLS,
        gap: 10,
        padding: "9px 0",
        borderTop: "1px solid var(--line)",
        fontSize: 12.5,
        alignItems: "center",
      }}
    >
      <span style={{ fontWeight: 500 }}>{row.lecturer}</span>
      <span className="mono" style={{ fontSize: 11.5 }}>
        {row.school}
      </span>
      <span className="mono" style={{ fontSize: 11.5, color: "var(--txt2)" }}>
        {row.account ?? "—"}
      </span>
      <span className="mono">{naira(row.amount_minor)}</span>
      <span
        style={{
          fontSize: 12,
          color: row.held ? "var(--warn)" : "var(--txt2)",
        }}
      >
        {row.held
          ? "Held · account not verified"
          : ready
            ? "Due"
            : `Due ${fmtDay(payDay)}`}
      </span>
    </div>
  )
}

/* ------------------------------------------------- §4 verification queue */

function AccountsToVerify({ queue }: { queue: HandoutAccountToVerify[] }) {
  const verify = useVerifyPayoutAccount()

  return (
    <Card>
      <div style={{ fontSize: 15, fontWeight: 600 }}>
        Payout accounts to verify
      </div>
      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
        A lecturer isn&apos;t paid until a second person here has checked the
        account name against their staff record. Until then their pay is held,
        not lost.
      </div>

      {queue.map((v) => (
        <div
          key={v.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 0",
            borderTop: "1px solid var(--line)",
            marginTop: 8,
            fontSize: 12.5,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 500 }}>{v.lecturer}</div>
            <div
              className="mono"
              style={{ fontSize: 11.5, color: "var(--txt2)", marginTop: 2 }}
            >
              {v.account}
            </div>
            <div
              style={{
                fontSize: 11.5,
                marginTop: 2,
                color: v.name_matches ? "var(--accent)" : "var(--warn)",
              }}
            >
              {v.name_matches
                ? "✓ Name matches"
                : "Name differs… check with them"}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              verify.mutate(v.id, {
                onSuccess: () =>
                  toast.success(`${v.lecturer}'s account verified.`),
                onError: (e) =>
                  toast.error(
                    errorMessage(e, "That account could not be verified.")
                  ),
              })
            }
            disabled={verify.isPending}
            style={{
              border: 0,
              background: "var(--accent)",
              color: "#fff",
              borderRadius: 9,
              padding: "7px 12px",
              fontSize: 12.5,
              fontWeight: 500,
              cursor: verify.isPending ? "default" : "pointer",
            }}
          >
            Verify
          </button>
        </div>
      ))}

      {queue.length === 0 ? (
        <div
          style={{ padding: "12px 0", fontSize: 12.5, color: "var(--txt3)" }}
        >
          Nothing waiting.
        </div>
      ) : null}
    </Card>
  )
}

/* ------------------------------------------------------ §4 pay day setting */

function PayDaySetting({ setting }: { setting: HandoutSalesBlock["pay_day"] }) {
  const save = useSavePayDay()
  const [picked, setPicked] = useState<number | null>(null)
  const day = picked ?? setting.day
  const changed = picked !== null && picked !== setting.day

  return (
    <Card>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Pay day</div>
      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
        One day each month. Every lecturer is paid everything they&apos;re owed,
        like payroll.
      </div>

      <div style={{ fontSize: 12, color: "var(--txt3)", margin: "12px 0 6px" }}>
        Day of the month
      </div>

      <div
        role="radiogroup"
        aria-label="Pay day"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, minmax(0, 40px))",
          gap: 5,
        }}
      >
        {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => {
          const on = n === day
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPicked(n)}
              className="mono"
              style={{
                height: 34,
                borderRadius: 9,
                border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                background: on ? "var(--accent)" : "transparent",
                color: on ? "#fff" : "var(--txt)",
                fontSize: 12.5,
                fontWeight: on ? 600 : 500,
                cursor: "pointer",
                padding: 0,
              }}
            >
              {n}
            </button>
          )
        })}
      </div>

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
        Days 29–31 aren&apos;t offered, so every month has a pay day.
      </div>

      <div
        style={{
          background: "var(--panel)",
          borderRadius: 11,
          padding: "10px 12px",
          marginTop: 12,
          fontSize: 12.5,
          color: "var(--txt2)",
          lineHeight: 1.55,
        }}
      >
        Every month on the {ordinal(setting.day)}. Each pay day pays every
        lecturer everything they earned up to 23:59 the day before. Next:{" "}
        {setting.next.map((d) => fmtDay(d)).join(" · ")}.
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 10,
        }}
      >
        <span
          style={{
            fontSize: 11.5,
            color: "var(--txt4)",
            flex: 1,
            lineHeight: 1.5,
          }}
        >
          {changed
            ? `The next pay day becomes ${fmtDay(nextFor(picked, setting))}. Nobody's money moves; it's just paid on the new day.`
            : "Lecturers see the pay day on their Handouts page."}
        </span>
        <button
          type="button"
          onClick={() =>
            picked !== null &&
            save.mutate(
              { day_of_month: picked },
              {
                onSuccess: () => {
                  toast.success(
                    `Pay day is now the ${ordinal(picked)} of every month.`
                  )
                  setPicked(null)
                },
                onError: (e) =>
                  toast.error(errorMessage(e, "Pay day could not be saved.")),
              }
            )
          }
          aria-disabled={!changed || save.isPending}
          disabled={!changed || save.isPending}
          style={{
            border: 0,
            background: changed ? "var(--accent)" : "var(--txt4)",
            color: "#fff",
            borderRadius: 10,
            padding: "9px 14px",
            fontSize: 13,
            fontWeight: 500,
            cursor: changed ? "pointer" : "default",
          }}
        >
          Save pay day
        </button>
      </div>
    </Card>
  )
}

/* ----------------------------------------------------------- §4 share rate */

function ShareRate({ rate }: { rate: HandoutSalesBlock["share_rate"] }) {
  const confirm = useConfirm()
  const save = useSaveShareRate()
  const live = rate.rate_bps === null ? null : rate.rate_bps / 100
  const [typed, setTyped] = useState(live === null ? "" : String(live))

  const problem = rateProblem(typed)
  const same = problem === null && live !== null && Number(typed) === live

  async function onSave() {
    if (problem !== null || same) return

    const next = Number(typed)
    const ok = await confirm({
      title: `Change Qverse's share to ${next}%?`,
      body: `Every handout sale from now on, at every school, gives Qverse ${next}%${live === null ? "" : ` (it's ${live}% now)`}. Sales already made keep the rate they were sold at, so no lecturer's balance changes.`,
      label: `Change to ${next}%`,
    })

    if (!ok) return

    save.mutate(
      { percent: typed.trim() },
      {
        onSuccess: () =>
          toast.success(`Qverse's share is now ${next}% for new sales.`),
        onError: (e) =>
          toast.error(errorMessage(e, "The rate could not be saved.")),
      }
    )
  }

  return (
    <Card>
      <div style={{ fontSize: 15, fontWeight: 600 }}>
        Qverse&apos;s share of each sale
      </div>
      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
        One rate for every school and every lecturer.
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 12,
          flexWrap: "wrap",
        }}
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          inputMode="decimal"
          aria-label="Qverse share, percent"
          className="mono"
          style={{
            width: 80,
            border: `1px solid ${problem !== null ? "var(--neg)" : "var(--line-strong)"}`,
            background: "var(--surface-solid)",
            borderRadius: 10,
            padding: "9px 11px",
            fontSize: 15,
          }}
        />
        <span style={{ fontSize: 14 }}>%</span>
        <button
          type="button"
          onClick={onSave}
          aria-disabled={problem !== null || same || save.isPending}
          disabled={problem !== null || same || save.isPending}
          style={{
            border: 0,
            background:
              problem !== null || same ? "var(--txt4)" : "var(--accent)",
            color: "#fff",
            borderRadius: 10,
            padding: "9px 14px",
            fontSize: 13,
            fontWeight: 500,
            cursor: problem !== null || same ? "default" : "pointer",
          }}
        >
          Save
        </button>
        {problem === null ? (
          <span style={{ fontSize: 12, color: "var(--txt2)" }}>
            On a ₦2,000 handout: Qverse {naira(2000 * Number(typed))}, lecturer{" "}
            {naira(200000 - 2000 * Number(typed))}
          </span>
        ) : null}
      </div>

      {problem !== null ? (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 6 }}>
          {problem}
        </div>
      ) : null}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
        A new rate applies to sales from the moment it&apos;s saved. Every sale
        keeps the rate it was sold at.
      </div>

      <div style={{ marginTop: 8 }}>
        {rate.history.map((x, i) => (
          <div
            key={`${x.rate_bps}-${x.effective_from}-${i}`}
            style={{
              display: "flex",
              gap: 10,
              padding: "6px 0",
              borderTop: "1px solid var(--line)",
              fontSize: 12,
            }}
          >
            <span className="mono" style={{ width: 44 }}>
              {x.rate_bps / 100}%
            </span>
            <span style={{ flex: 1, color: "var(--txt2)" }}>
              {i === 0 ? "Current · " : ""}
              from{" "}
              {x.effective_from === null ? "—" : fmtDayYear(x.effective_from)}
              {x.set_by === null ? "" : ` · set by ${x.set_by}`}
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ---------------------------------------------------------------- helpers */

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 18px",
      }}
    >
      {children}
    </div>
  )
}

function Stat({ k, v, s }: { k: string; v: string; s: string }) {
  return (
    <Card>
      <div style={{ fontSize: 12, color: "var(--txt3)" }}>{k}</div>
      <div
        className="mono"
        style={{ fontSize: 22, fontWeight: 600, marginTop: 6 }}
      >
        {v}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--txt3)", marginTop: 4 }}>
        {s}
      </div>
    </Card>
  )
}

/** "25th", "1st", "2nd", "3rd" — §4 writes the day as an ordinal in prose. */
export function ordinal(n: number): string {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  switch (n % 10) {
    case 1:
      return `${n}st`
    case 2:
      return `${n}nd`
    case 3:
      return `${n}rd`
    default:
      return `${n}th`
  }
}

/**
 * §4's cutoff line names the day BEFORE the pay day, because a cycle ends at
 * 23:59 the day before.
 */
export function dayBeforeIso(iso: string): string {
  const dt = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(dt.getTime())) return iso
  dt.setUTCDate(dt.getUTCDate() - 1)

  /*
   * BUILT FROM THE UTC PARTS, not `.toISOString().slice(0, 10)`. The console
   * forbids that slice because it is the UTC day read as today, and a date
   * derived from a clock that way is a day out for half of Lagos's evening.
   * Here the input is already a plain pay-day date with no time, so stepping
   * it in UTC is exact arithmetic rather than a reading of "now" — but the
   * guard cannot tell those apart, and it is right not to try.
   */
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0")
  const d = String(dt.getUTCDate()).padStart(2, "0")

  return `${y}-${m}-${d}`
}

/**
 * Which pay day a newly picked day lands on.
 *
 * The server answers this properly (it owns the Lagos arithmetic and whether
 * this month's has already been paid); until the save lands, the note beside
 * the button needs something to name, and the honest local approximation is
 * the picked day in the month of the current next pay day.
 */
export function nextFor(
  picked: number | null,
  setting: HandoutSalesBlock["pay_day"]
): string {
  const base = setting.next[0]
  if (picked === null || base === undefined) return base ?? ""
  return `${base.slice(0, 8)}${String(picked).padStart(2, "0")}`
}

/** §4's three refusals, in the order the canvas tests them. */
export function rateProblem(typed: string): string | null {
  const v = typed.trim()
  if (v === "" || !/^\d+(\.\d+)?$/.test(v)) return "Enter a percentage."
  const n = Number(v)
  if (n < 0 || n > 50) return "Use a rate between 0 and 50%."
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return "Use at most two decimal places."
  return null
}
