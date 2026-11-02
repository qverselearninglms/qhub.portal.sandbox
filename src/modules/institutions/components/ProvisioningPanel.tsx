"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"
import {
  useProvisioningProgress,
  useResumeProvisioning,
} from "@/modules/institutions/hooks/use-institution-mutations"
import type { ProvisioningProgress } from "@/modules/institutions/types"
import {
  announcedRunCompletions,
  claimRunCompletion,
  PROVISIONED_DONE,
  provisionedPanelTreatment,
  provisionedPanelVariant,
  provisionedTitle,
  provisioningReadyToast,
} from "@/modules/institutions/wizardAdmin"

/**
 * The failed state's title (MI:3550).
 *
 * The drawn title names the step as well as its number — "… of {total} —
 * {{ pvFailLabel }}" — because "step 7 of 12" on its own tells an operator
 * nothing about what broke, and the whole point of this state is that it is
 * readable without opening the audit trail. The label comes off the run's own
 * step list, keyed on the step it stopped in, so it is the same wording as the
 * ✕ line above it rather than a second vocabulary for the same operations.
 *
 * A run that stopped without naming a step — a worker killed between two of
 * them — gets the number alone. A dash with nothing after it would read as a
 * missing label rather than as a run that never recorded one.
 *
 * ===================================================================
 * AND WITH NO RUN TO READ, THERE IS NO DENOMINATOR TO PRINT
 * ===================================================================
 * This used to fall back to a hardcoded `?? 10`, which was WRONG BEFORE IT
 * WAS EVER STALE: the server's catalogue already held eleven steps when this
 * said ten, and it holds twelve now. Nobody drew "10" — it was invented here,
 * and an operator reading "step 1 of 10" was being told a total no part of
 * the system believed.
 *
 * Bumping it to 12 would buy exactly one append's worth of correctness and
 * then lie again, silently, because no test can notice a fallback agreeing
 * with a server it never asks. So the fallback is GONE: with no progress to
 * read, the title prints the step alone.
 *
 * That is the rule the paragraph above already applies to the missing label —
 * print what is known, omit what is not, rather than render a placeholder an
 * operator cannot tell from data. The total is drawn whenever the poll has
 * answered, which is every state except the first frame.
 */
export function provisioningFailedTitle(data?: ProvisioningProgress): string {
  const step = (data?.completed ?? 0) + 1
  const title =
    data === undefined
      ? `Provisioning failed at step ${step}`
      : `Provisioning failed at step ${step} of ${data.total}`

  const failedAt = data?.failedAt
  const label = data?.steps.find((s) => s.key === failedAt)?.label

  return label === undefined ? title : `${title} — ${label}`
}

/**
 * RULINGS_B158 §2 — the running row's live clock, and the sentence that sits
 * on one row only.
 *
 * §2 is the answer to the 8% bar, and it is an answer by refusal: "The row
 * count stays 12. Don't sub-divide the schema build." and "The percentage
 * stays as the truthful count of finished steps." What moves instead is a
 * clock, because the bar was CORRECT and still read as a hung run — the
 * schema build holds about 90% of the clock while weighing one twelfth of the
 * bar, and the tester left the only screen that would have told them the run
 * had failed.
 */
const RUNNING_PREFIX = "running · "

/**
 * The extra sentence, on the schema-build row and nowhere else (§2:17).
 *
 * It opens with its own "· " because it is appended to the clock, which is
 * how the canvas composes it: "running · 1m 42s · this step takes most of the
 * run…".
 */
const SCHEMA_BUILD_NOTE =
  "· this step takes most of the run, usually about 2 minutes. Stay on this screen."

/**
 * SELECTED BY STEP KEY, NOT BY A LABEL REGEX, and this is the one place a
 * faithful port of the canvas would ship a defect.
 *
 * The canvas picks this row with `/schema|database|migrat/i` over the step's
 * own text. That regex was written against the canvas's OWN drawn op list,
 * where it matches the rows it was meant to. Against the production catalogue
 * it matches TWO — `migrated` and `database_created` ("Creating the
 * database") — so the note would appear twice, and the second time on a step
 * that finishes in a moment, telling an operator to settle in for two minutes
 * that are already over.
 *
 * The key is the stable half of a step and the label is Design's to rewrite,
 * so the key is what this attaches to.
 */
const SCHEMA_BUILD_STEP = "migrated"

/**
 * `{elapsed}` as §2's own example spells it — "running · 1m 42s".
 *
 * Ported exactly from the canvas's formatter rather than reinvented, because
 * three of its choices are visible and none is obvious:
 *
 *  - SECONDS ARE ROUNDED, not floored, so a clock read half a second after a
 *    step began does not sit on the previous number.
 *  - THE FLOOR IS 1s, NEVER 0s. A row that has just started reads "running ·
 *    1s"; "0s" reads as a clock that is not running, which is the one thing
 *    this line exists to deny.
 *  - THE SECONDS ARE ZERO-PADDED past a minute — "1m 00s", not "1m 0s" — so
 *    the number does not change width every ten seconds while it ticks.
 */
export function elapsedLabel(milliseconds: number): string {
  const seconds = Math.max(1, Math.round(milliseconds / 1000))

  if (seconds < 60) {
    return `${seconds}s`
  }

  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`
}

/**
 * The timed-out state, drawn once and shown in two places (MI:3542-3543).
 *
 * The canvas draws it inside the paused block, as a forecast of what the
 * Provisioning tab will show if nobody comes — and README:1562-1566 says the
 * tab shows that same designed state when a run actually lapses. One
 * treatment, therefore, rather than a second one invented for the real thing:
 * the pill and the sentence are the drawn ones either way, and only the
 * caption above them differs, because "IF THE RUN TIMES OUT" is a forecast
 * and would be false over a run that already has.
 */
function TimedOutLine() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span
        className="qhub-mono"
        style={{
          fontSize: 9.5,
          letterSpacing: ".05em",
          padding: "3px 8px",
          borderRadius: 6,
          color: "var(--txt3)",
          background: "var(--card)",
        }}
      >
        TIMED OUT · CLEANED UP
      </span>
      <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
        Paused 7 days with no credential — the tenant record was removed. Start
        the wizard again; the form&apos;s answers are kept for 30 days and
        prefill.
      </div>
    </div>
  )
}

/**
 * The drawn caption over the forecast (MI:3540).
 *
 * Only over the forecast: it names a tab the operator is not looking at, to
 * say where this run will be found after they close the wizard. A run that
 * has already timed out is being shown that state here and now.
 */
const TIMED_OUT_FORECAST_CAPTION =
  "IF THE RUN TIMES OUT — WHAT THE PROVISIONING TAB SHOWS"

/** The container the canvas draws around it (MI:3539). */
function TimedOutBlock({ forecast }: { forecast: boolean }) {
  return (
    <div
      style={{
        marginTop: forecast ? 10 : 14,
        border: "1px solid var(--line2)",
        borderRadius: 10,
        background: "var(--panel)",
        padding: "10px 13px",
      }}
    >
      {forecast && (
        <div
          style={{
            fontSize: 10,
            letterSpacing: ".08em",
            color: "var(--txt4)",
            marginBottom: 7,
          }}
        >
          {TIMED_OUT_FORECAST_CAPTION}
        </div>
      )}
      <TimedOutLine />
    </div>
  )
}

/**
 * A provisioning run in flight, lifted from the draft.
 *
 * Five states, not three. Running and done and failed are the obvious ones;
 * the other two exist because a dedicated database server's password is never
 * collected in the wizard — the run stops at step 1 and waits for a person,
 * and abandons itself if nobody comes.
 */
export function ProvisioningPanel({
  tenantId,
  name,
  host,
  domain,
  onDone,
  onBackToForm,
  onRetry,
}: {
  tenantId: number
  name: string
  /** Named in the credential prompt so nobody pastes the wrong server's secret. */
  host: string | null
  /** The institution's primary host, for the done state's address line. */
  domain: string
  onDone: () => void
  onBackToForm: () => void
  /**
   * Re-submits the answers this run was started with, unchanged (MI:3555).
   *
   * The panel does not own them — it was handed a tenant id, not a form — so
   * the dialog keeps the submitted payload and sends it again itself.
   */
  onRetry: () => void
}) {
  const { data } = useProvisioningProgress(tenantId)
  const resume = useResumeProvisioning(tenantId)

  const [password, setPassword] = useState("")

  /*
   * Which of the failure's two ways out is lit — and why two states here
   * where one boolean shipped.
   *
   * "Retry as-is" is a ghost button that washes as the pointer crosses it,
   * and its style is inline: there is no stylesheet behind it to carry a
   * `:hover`, so the wash is painted out of React state. State written for
   * the pointer alone leaves a keyboard sitting on the button while it stays
   * flat — the ring arrives from platform-tokens.css, the ground never does.
   *
   * `litRow`/`litRowHandlers` are the console shell's own answer to exactly
   * that (PlatformShell.tsx), taken as they are rather than written a second
   * time here: the pointer wins when it is on something, and a blur puts out
   * only what a focus lit.
   */
  const [retryHovered, setRetryHovered] = useState<"retry" | null>(null)
  const [retryFocused, setRetryFocused] = useState<"retry" | null>(null)
  const retryLit = litRow(retryHovered, retryFocused)

  const percent = data?.percent ?? 0
  const current = data?.steps.find((s) => !s.done)?.label ?? "Finishing up"

  /*
   * RULINGS_B158 §2's clock, ticked locally and NOT by polling faster.
   *
   * The poll stays at its 3s interval. A clock that ticks every second by
   * asking the server every second would turn one drawn reassurance into
   * sixty requests a minute per open wizard, against an endpoint that reads a
   * central row — and it would still only be as fresh as the last answer.
   * The instant the clock counts from is already in hand
   * (`currentStepStartedAt`), so only the rendering has to move.
   *
   * ABOVE THE EARLY RETURN, with the other hooks. The done/invited/
   * inviteFailed variants return before the progress view, so declaring these
   * inside that branch would be a conditional hook — a crash the type checker
   * does not catch.
   *
   * THE INTERVAL IS ONLY SET WHILE THERE IS SOMETHING TO TICK. The server
   * nulls `currentStepStartedAt` for every status but RUNNING, so the done
   * screen, a paused run and a stuck queue all carry no timer at all. The
   * cleanup is not optional either way: the panel unmounts mid-run whenever
   * the dialog goes back to the form, and an interval left behind would keep
   * calling setState on a dead tree.
   */
  const stepStartedAt = data?.currentStepStartedAt ?? null

  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (stepStartedAt === null) {
      return
    }

    /*
     * NOTHING IS SET ON ENTRY, and the formatter is why that is safe rather
     * than sloppy. `now` can be up to a second behind when a step advances,
     * so the first frame computes a span that is small or even slightly
     * negative — and `elapsedLabel` floors at 1s, so the new row reads
     * "running · 1s", which is true. Re-reading the clock here instead would
     * be a setState inside an effect for no visible gain.
     */
    const ticking = setInterval(() => setNow(Date.now()), 1000)

    return () => clearInterval(ticking)
  }, [stepStartedAt])

  /*
   * WHICH ROW IS RUNNING: the first one not done, by KEY rather than by label.
   * Two steps may one day share a label; none shares a key, and the clock
   * drawn on two rows would be worse than none.
   */
  const runningStepKey = data?.steps.find((s) => !s.done)?.key ?? null

  const failed = data?.status === "FAILED"
  const paused = data?.awaitingCredential === true
  const timedOut = data?.timedOut === true
  const done = data?.status === "SUCCEEDED"

  /*
   * The ready toast fires on the run's completion event, never on the POST's
   * 202 (Bundle 65 ruling 9(a)). This panel's poll is the console's only
   * observer of that event for a wizard run; the Operations page's
   * Provisioning rows share the query but announce nothing. Once per run: the
   * page's record is keyed on the tenant id, so re-renders, StrictMode's
   * second effect and a remount all find it already claimed. A panel closed
   * before the run finishes stops polling, and no toast ever fires.
   */
  useEffect(() => {
    if (claimRunCompletion(announcedRunCompletions, tenantId, data)) {
      toast.success(provisioningReadyToast(name))
    }
  }, [data, name, tenantId])

  const variant = provisionedPanelVariant(data)

  /*
   * The done state (MI40:3566-3574), which replaces the progress view as the
   * canvas's wizDone does, in the variant the run earned: `invited` as drawn
   * (bundle 64), or `inviteFailed`, ruling 9(b)'s amber variant with its own
   * sentence (a stand-in treatment — see provisionedPanelTreatment). The CLI's
   * `admin_created` ending keeps the plain done rendering below, which says
   * nothing about an invitation.
   *
   * No console bell line: Bundle 65 ruling 9(d) — MI42:8198's "provisioned ·
   * {host} · invitation sent to the primary admin" line ships when
   * provisioning results reach the bell. Until then this done screen is the
   * only receipt.
   */
  if (variant !== null) {
    const drawn = provisionedPanelTreatment(variant)

    return (
      <div style={{ textAlign: "center", padding: "26px 20px 10px" }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 999,
            background: drawn.disc,
            margin: "0 auto 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            style={{ stroke: drawn.glyph }}
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6.5L9.4 17.1 4.5 12.2" />
          </svg>
        </div>
        <div
          style={{ fontSize: 19, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          {provisionedTitle(name)}
        </div>
        {domain !== "" && (
          <div
            className="qhub-mono"
            style={{ fontSize: 13, color: "var(--accent)", marginTop: 8 }}
          >
            {domain}
          </div>
        )}
        <p
          style={{
            fontSize: 13.5,
            color: "var(--txt2)",
            lineHeight: 1.6,
            maxWidth: "52ch",
            margin: "12px auto 0",
          }}
        >
          {drawn.body}
        </p>
        <button
          type="button"
          onClick={onDone}
          style={{
            display: "inline-flex",
            marginTop: 18,
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13.5,
            fontWeight: 500,
            padding: "11px 22px",
            borderRadius: 11,
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          {PROVISIONED_DONE}
        </button>
      </div>
    )
  }

  return (
    <div style={{ padding: "8px 4px 12px" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
        <div
          style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          Provisioning {name}
        </div>
        <div
          className="qhub-mono"
          style={{
            marginLeft: "auto",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--accent)",
          }}
        >
          {percent}%
        </div>
      </div>

      <div
        style={{
          height: 8,
          borderRadius: 999,
          background: "var(--panel)",
          marginTop: 12,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${percent}%`,
            background: "linear-gradient(90deg, var(--accent), var(--series2))",
            borderRadius: 999,
            transition: "width .55s cubic-bezier(.3,.7,.3,1)",
          }}
        />
      </div>

      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 8 }}>
        {done
          ? "Done"
          : paused
            ? "Waiting for the database password"
            : `${current}…`}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 7,
          marginTop: 16,
          border: "1px solid var(--line2)",
          borderRadius: 12,
          background: "var(--panel)",
          padding: "14px 16px",
          maxHeight: 280,
          overflow: "auto",
        }}
      >
        {(data?.steps ?? []).map((step) => {
          const isFailure = failed && data?.failedAt === step.key

          return (
            <div
              key={step.key}
              style={{ display: "flex", alignItems: "baseline", gap: 10 }}
            >
              <div
                style={{
                  flex: "0 0 14px",
                  textAlign: "center",
                  fontSize: 12,
                  fontWeight: 700,
                  color: step.done
                    ? "var(--accent)"
                    : isFailure
                      ? "var(--neg)"
                      : "var(--txt4)",
                }}
              >
                {step.done ? "✓" : isFailure ? "✕" : "·"}
              </div>
              <div style={{ minWidth: 0 }}>
                <span
                  style={{
                    fontSize: 12.5,
                    fontWeight: step.done || isFailure ? 500 : 400,
                    color: step.done
                      ? "var(--txt)"
                      : isFailure
                        ? "var(--neg)"
                        : "var(--txt3)",
                  }}
                >
                  {step.label}
                </span>

                {/*
                  RULINGS_B158 §2's sub-line: an accent dot, then "running ·
                  {elapsed}", and on the schema-build row only the sentence
                  that tells an operator to stay put.

                  GATED ON THE SERVER'S OWN NULL plus this being the running
                  row and not the failed one. The field is absent for every
                  status but RUNNING, so a done, paused, queued or timed-out
                  run draws nothing here and keeps exactly the rendering it
                  has today — which is what §2 asks for, since it draws a
                  clock for the running row and says nothing about the others.

                  THE ROW'S GUTTER MARK IS DELIBERATELY NOT TOUCHED. The
                  canvas draws it as "…" in --series2 at weight 600 and this
                  panel draws "·" in --txt4; §2 rules on the dot in THIS
                  sub-line and nothing else, so changing the mark would be an
                  undrawn decision smuggled in beside a ruled one.
                */}
                {stepStartedAt !== null &&
                step.key === runningStepKey &&
                !isFailure ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 6,
                      marginTop: 3,
                    }}
                  >
                    <span
                      style={{
                        flex: "0 0 auto",
                        width: 5,
                        height: 5,
                        borderRadius: 999,
                        background: "var(--accent)",
                      }}
                    />
                    <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                      {RUNNING_PREFIX}
                      {elapsedLabel(now - new Date(stepStartedAt).getTime())}
                      {step.key === SCHEMA_BUILD_STEP
                        ? ` ${SCHEMA_BUILD_NOTE}`
                        : ""}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      {paused && (
        <div
          style={{
            marginTop: 14,
            background: "var(--warn-bg)",
            border: "1px solid var(--warn)",
            borderRadius: 12,
            padding: "14px 16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              className="qhub-mono"
              style={{
                fontSize: 9.5,
                letterSpacing: ".05em",
                padding: "3px 8px",
                borderRadius: 6,
                color: "var(--warn)",
                background: "var(--card)",
              }}
            >
              PAUSED · WAITING FOR CREDENTIAL
            </span>
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>
              step 1{data === undefined ? "" : ` of ${data.total}`} · the tenant
              record exists, nothing else has been built
            </div>
          </div>

          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 8,
            }}
          >
            The job needs the database password for{" "}
            <span className="qhub-mono" style={{ fontSize: 11.5 }}>
              {host ?? "the dedicated server"}
            </span>
            . It is entered once, stored encrypted on the tenant record, and
            never shown again — this prompt is the only place it ever exists in
            a browser. (A dedicated secret manager is on the roadmap; until then
            this is an encrypted column, and we say so.)
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 12,
              alignItems: "center",
            }}
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Database password"
              aria-label="Database password"
              style={{
                flex: 1,
                minWidth: 0,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "10px 13px",
                fontSize: 13,
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline
                // outline beats it outright.
                fontFamily: "inherit",
              }}
            />
            <button
              type="button"
              disabled={password.length < 8 || resume.isPending}
              onClick={() =>
                resume.mutate(password, { onSuccess: () => setPassword("") })
              }
              style={{
                background:
                  password.length >= 8 ? "var(--accent)" : "var(--panel)",
                color: password.length >= 8 ? "#fff" : "var(--txt4)",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "10px 16px",
                borderRadius: 10,
                cursor: password.length >= 8 ? "pointer" : "default",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {resume.isPending ? "Resuming…" : "Store encrypted & resume"}
            </button>
          </div>

          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 9 }}>
            Safe to close — the run stays paused for <b>7 days</b>; anyone with
            the onboarding permission can supply the credential from the
            Provisioning tab. After 7 days the run times out and the tenant
            record is cleaned up — nothing half-provisioned is left in the
            estate.
          </div>

          {/*
            What happens if nobody comes, drawn inside this block rather than
            promised somewhere else (MI:3539-3545). The sentence above ends at
            "cleaned up"; this is the state that sentence leaves behind, shown
            as the Provisioning tab will show it.
          */}
          <TimedOutBlock forecast />
        </div>
      )}

      {/*
        The run that did lapse (README:1562-1566). Its tenant record is gone,
        so this panel is what is left of the onboarding; the sentence tells
        the operator what to do about it, and the wizard's next open is where
        the kept answers come back.
      */}
      {timedOut && <TimedOutBlock forecast={false} />}

      {failed && (
        <div
          style={{
            marginTop: 14,
            background: "var(--neg-bg)",
            border: "1px solid var(--neg)",
            borderRadius: 12,
            padding: "13px 16px",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--neg)" }}>
            {provisioningFailedTitle(data)}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 6,
            }}
          >
            {data?.error ?? "The run stopped before it finished."}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
            Nothing was left half-built — completed steps were rolled back. Fix
            the inputs and retry; the run and its failure are in the audit
            trail.
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              type="button"
              onClick={onBackToForm}
              style={{
                background: "var(--accent)",
                color: "#fff",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Back to the form
            </button>

            {/*
              The second way out of a failure, drawn beside the first
              (MI:3555). "Fix the inputs and retry" is the line above it;
              this is the other case — nothing to fix, the step that broke was
              not the answers (a server that refused a connection, a migration
              that timed out) — and re-typing five screens of a form to say so
              is a punishment for the run's failure rather than a fix for it.
              Ghost rather than accent: the run rolled back, so neither button
              is the dangerous one, and the form is still the likelier answer.
            */}
            <button
              type="button"
              onClick={onRetry}
              {...litRowHandlers("retry", setRetryHovered, setRetryFocused)}
              style={{
                background:
                  retryLit === "retry" ? "var(--ghost-hover)" : "transparent",
                border: "1px solid var(--line-strong)",
                color: "var(--txt2)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Retry as-is
            </button>
          </div>
        </div>
      )}

      {!paused && !failed && !timedOut && (
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          Safe to close — provisioning runs server-side as a queued job; this
          view polls it every 3 seconds, and every operation is written to the
          audit trail.
        </div>
      )}

      {done && (
        <button
          type="button"
          onClick={onDone}
          style={{
            display: "inline-flex",
            marginTop: 18,
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13.5,
            fontWeight: 500,
            padding: "11px 22px",
            borderRadius: 11,
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Done
        </button>
      )}
    </div>
  )
}
