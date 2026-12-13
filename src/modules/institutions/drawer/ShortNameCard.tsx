"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"

import {
  SHORT_NAME_CONFIRMED_PILL,
  SHORT_NAME_EMPTY,
  SHORT_NAME_SHAPE,
  SHORT_NAME_SUGGESTED_PILL,
  shortNameUseLabel,
} from "../wizardAdmin"
import {
  RESCUE_CHIP,
  divergeBody,
  divergeReady,
  divergeTitle,
  lockedChip,
  rescueLine,
  stoodDownLine,
} from "./short-name-drawn"
import { shortNameRowState } from "./short-name-row-state"

/**
 * The short name, on the drawer's Overview tab — MI canvas, IDENTITY section.
 *
 * ===================================================================
 * WHY THIS MATTERS MORE THAN A NAME FIELD USUALLY WOULD
 * ===================================================================
 * `tenants.short_name` prints on every statement reference, receipt and
 * report: `RS-KASU-202610`. It had no console control at all, so a freshly
 * onboarded school kept the DERIVED initials — KSU for Kaduna State
 * University, not KASU — and an operator had no way to correct it.
 *
 * "The provisioning wizard does not carry the field either, so this is the
 * only place it can be set" stood here and is FALSE as of this reading:
 * `components/ProvisionInstitutionDialog.tsx:61,72,240,257` carries it through
 * `shortNameState` and `shortNameUseLabel`, and `TenantController.php:149-150`
 * maps it and stamps `short_name_confirmed_by` on provision. So this card is
 * the only place it can be CORRECTED, not the only place it can be set — and
 * the wizard, which ships `Use ${short}` as one press, was the surface getting
 * this right while the card below demanded a retype.
 *
 * Each issued statement pins its own copy (`remittance_statements.short_name`),
 * so correcting it here never rewrites history — but it does decide every
 * reference issued afterwards, which is why the card says so in as many words.
 *
 * ===================================================================
 * THE DRAWN LOCK CHIP, AND THE PREMISE THAT RETIRED IT
 * ===================================================================
 * This card used to say the chip could not be built: "Nothing backs it —
 * there is no statement count in the response and no refusal after the first
 * statement is issued. The rule exists in prose only."
 *
 * That was true when it was written and BOTH HALVES ARE NOW FALSE. The count
 * is served (`TenantShortNameService::describe()`, whose own comment names
 * this card: "The card deliberately omitted that chip rather than invent the
 * number; this is the number"), and the refusal is enforced — a change while
 * statements exist throws `TenantShortNameRefused::locked`. So the withheld
 * element became a lift, and nothing noticed until the whole remainder was
 * re-verified. A withholding is only as good as its premise, and a premise
 * about the server has to be re-read when the server moves.
 *
 * WHAT THE LOCK DOES ON THIS SCREEN is what the canvas draws: the editable
 * row is REPLACED by the name and the chip (`snEdit: !(lockN > 0)`), rather
 * than the field being left open to type into and refused on submit — which
 * is what shipped, and meant an operator learnt the rule from a 409.
 *
 * IT IS STRICTER THAN THE SERVER, DELIBERATELY — and since 2026-12-11 it is
 * stricter in a LARGER way than this paragraph used to claim, which is the
 * paragraph above happening to this one. The refusal was asked of a change
 * against the STORED column (`$short !== $stored`). That column is NULL until
 * someone confirms a name, so the FIRST EVER confirmation read as a change and
 * was refused for good once a statement had gone out. The server now compares
 * against the segment the school's existing references already carry, and
 * stands the lock down entirely when that segment is unreachable — invalid, or
 * held by another school.
 *
 * So re-confirming the name in use is no longer merely "still accepted while
 * locked": for one population it is the ONLY way out, and hiding the field
 * removes it. A school that never confirmed a name, whose statements went out
 * under the derived one, now reads `Suggested` beside a chip saying the name is
 * locked — two labels that contradict each other, with no way to act on either.
 *
 * The safe direction is still the screen offering less than the API allows,
 * never more, and that is still the drawing: the canvas's `Confirm` sits inside
 * `snEdit`, so no locked-state action exists to lift. Nothing was invented
 * here. The state is filed as `DESIGN_ASKS.md` §10, with its claims verified
 * against the canvas and the service, rather than guessed at.
 */

type ShortName = {
  shortName: string | null
  derived: string
  confirmed: boolean
  confirmedAt: string | null

  /**
   * How many issued statements already carry a name — and the number the
   * drawn lock chip renders.
   *
   * It has been on the wire since B133 §4 (`TenantShortNameService::
   * describe()`, returned raw by the controller's `show()`), and the TYPE
   * discarded it, so nothing on this screen could see it.
   */
  statementCount: number

  /**
   * WHETHER THE LOCK ACTUALLY BINDS — B208 ask 6, served by
   * `TenantShortNameService::describe()`.
   *
   * NOT `statementCount > 0`, which is what this card used to test. That
   * conflates two opposite rows: a school whose lock binds has no field at
   * all, while a school whose lock STOOD DOWN — because the segment its
   * statements carry is not a short name it can be given — keeps the ordinary
   * field and gains a warning. The API decides which; the card reads it.
   *
   * The pair encodes three states, and the API commit says so: true is the
   * locked row, false with statements is the stood-down row, false without is
   * the ordinary one.
   */
  lockApplies: boolean

  /**
   * The segment the existing statements already carry, which the rescue row
   * draws as its value and offers in one press ("Use {inUse}").
   *
   * Computed by the same expression the write re-checks, so the button cannot
   * offer a value its own endpoint would refuse.
   */
  inUse: string
}

const MAX = 20

import { SHORT_NAME_ANCHOR } from "@/modules/institutions/drawer/go-live-anchors"
import { institutionKeys } from "@/modules/institutions/hooks/query-keys"

export { SHORT_NAME_ANCHOR }

export function ShortNameCard({
  tenantId,
  school,
}: {
  tenantId: number
  /**
   * The school's name, for the rescue row's line and the typed confirmation's
   * title — B208 ask 6 Q1 and Q6 both name it.
   *
   * TAKEN AS A PROP rather than read here: `OverviewTab` already has the
   * institution and already composes this exact string for the go-live card
   * (`goLiveSchoolName`), so a second read would be a second answer to the
   * same question — and the two cards sit one above the other.
   */
  school: string
}) {
  const queryClient = useQueryClient()
  const confirmDialog = useConfirm()
  const [draft, setDraft] = useState<string | null>(null)

  /*
   * THE REFUSAL, DRAWN UNDER THE FIELD — B208 ask 6 Q4.
   *
   * It used to go to a toast. "A refusal is about the value in the field, so
   * it belongs next to the field": a toast appears away from the control, is
   * gone in a few seconds, and leaves the operator looking at an unchanged
   * field with no reason beside it. Held in state so it survives until the
   * next attempt, and cleared when one starts.
   */
  const [refused, setRefused] = useState("")

  const { data, isLoading } = useQuery({
    queryKey: ["institutions", tenantId, "short-name"],
    queryFn: () =>
      apiClient.get<ShortName>(`/platform/tenants/${tenantId}/short-name`, {
        access_token: true,
      }),
  })

  const confirm = useMutation({
    mutationFn: (shortName: string) =>
      apiClient.post<ShortName, { shortName: string }>(
        `/platform/tenants/${tenantId}/short-name`,
        { shortName },
        { access_token: true }
      ),
    onSuccess: (saved) => {
      setDraft(null)
      queryClient.setQueryData(["institutions", tenantId, "short-name"], saved)
      queryClient.invalidateQueries({ queryKey: ["institutions", tenantId] })

      /*
       * AND THE INSTITUTION ITSELF — B207 ask 11 made this load-bearing.
       *
       * The line above looks like it covers everything under this tenant and
       * does not: `institutionKeys.detail(id)` is
       * `["institutions", "detail", id]`, so element 1 is the literal
       * "detail" where the line above puts the tenant's id. The prefix
       * therefore reaches the go-live checklist
       * (`["institutions", tenantId, "go-live"]`) — which is exactly why row 2
       * has always been the one row that ticks itself — and misses the
       * institution.
       *
       * That cost nothing while the drawer read only `name` and `shortName`
       * off the institution, since confirming a name changes neither. Ask 11
       * put `shortNameConfirmed` there and made the go-live card's heading
       * depend on it, so without this the operator confirms "KASU", watches
       * row 2 tick to ✓, and reads "Mark Kaduna State University live" on the
       * button beside it for the next two minutes.
       *
       * Measured against a real QueryClient in
       * `short-name-invalidation.test.ts` rather than reasoned about, because
       * the two keys look interchangeable.
       */
      queryClient.invalidateQueries({
        queryKey: institutionKeys.detail(tenantId),
      })
      toast.success(
        `Short name confirmed — references read RS-${saved.shortName}-YYYYMM.`
      )
    },
    onMutate: () => setRefused(""),
    /*
     * INLINE, NOT A TOAST — B208 ask 6 Q4. The server composes the sentence:
     * its refusals name the other school that holds the name, which this
     * screen cannot see, so `writeFailure` is still what renders it — only
     * where it lands has changed.
     */
    onError: (error) => setRefused(writeFailure(error)),
  })

  if (isLoading || !data) {
    return null
  }

  /*
   * THE SUGGESTION IS THE DERIVED VALUE, and it is shown as a suggestion
   * rather than silently saved — that is the whole difference between KASU and
   * KSU. An operator who does nothing leaves the school on the derived
   * initials, so the card has to make the unconfirmed state visible.
   */
  /*
   * The row's derived state is a pure function, in `short-name-row-state.ts`
   * — `draft` lives in component state, so a test that renders this card to a
   * string only ever sees `draft === null`, and the state that most needed
   * pinning (a CLEARED field must not commit the derived name) is one a static
   * render cannot reach. Why the arming predicate is NOT `dirty`, and the two
   * ways a naive fix goes wrong, are recorded there with the canvas lines.
   */
  /*
   * `dirty` AND `valid` ARE NO LONGER READ HERE. Both were only ever consumed
   * as the pair `dirty && !valid`, spelled out three times — the border, the
   * invalid flag and the refusal line — and the card got the pair wrong: a
   * cleared field on a school with no stored name is not `dirty`, so it was
   * refused silently. `showsShapeRefusal` is that decision made once, in the
   * module that can be tested with a draft in hand.
   */
  const {
    showing,
    candidate,
    armed,
    row,
    needsTypedConfirm,
    showsShapeRefusal,
  } = shortNameRowState({
    shortName: data.shortName,
    derived: data.derived,
    confirmed: data.confirmed,
    draft,
    statementCount: data.statementCount,
    lockApplies: data.lockApplies,
    inUse: data.inUse,
  })

  /**
   * PRESSING "USE {SHORT}" — and the one place that asks first.
   *
   * B208 ask 6 Q6 puts typed confirmation HERE AND NOWHERE ELSE on this card.
   * The rescue row commits straight through, because the value it sends is the
   * one the school's statements already carry: nothing diverges, so there is
   * nothing to warn about. The stood-down row is the opposite — its school's
   * future references stop matching the ones it has already sent — and that is
   * the case worth stopping an operator over.
   *
   * THE SHARED DIALOG, not a second one hand-copied beside it: `ConfirmProvider`
   * already holds the one confirm on this console, and its `field.ready` is the
   * enforcement point that keeps the affirmative out of reach until the typed
   * value matches.
   */
  const commit = async (value: string) => {
    if (!needsTypedConfirm) {
      confirm.mutate(value)
      return
    }

    const agreed = await confirmDialog({
      title: divergeTitle(value, school),
      body: divergeBody(data.statementCount, data.inUse, value),
      label: shortNameUseLabel(value),
      field: {
        // Rendered as the input's aria-label only, so it carries the
        // instruction itself rather than a shorter caption of it.
        label: `Type ${value} to confirm`,
        placeholder: value,
        initial: "",
        ready: (typed) => divergeReady(typed, value),
        onChange: () => {},
      },
    })

    if (agreed) confirm.mutate(value)
  }

  /*
   * `snLocked` USED TO BE DERIVED HERE, as MI:7577's `lockN > 0`:
   *
   *   const locked = data.statementCount > 0
   *
   * ITS DELETION IS THE POINT OF B208 ASK 6. The old note argued it should be
   * read off the server's count rather than off `confirmed`, "and the two
   * facts are not the same" — right about that, and still one fact short. The
   * count cannot tell a lock that BINDS from one that has STOOD DOWN because
   * the segment its statements carry can never be granted, and those are now
   * opposite rows: no field at all, versus the ordinary field plus a warning.
   *
   * `row` above reads the server's `lockApplies`, so the card stops deciding
   * a question the API answers.
   */

  return (
    <section
      id={SHORT_NAME_ANCHOR}
      style={{
        border: "1px solid var(--line-strong)",
        background: "var(--card)",
        padding: "16px 18px",
        // B207 ask 7's 16px, and ask 3's transition. The resting box-shadow is
        // none — this card ships flat — and the jump restores whatever it
        // finds rather than assuming that.
        scrollMarginTop: 16,
        transition: "box-shadow .3s",
      }}
    >
      <div
        style={{
          fontFamily: "var(--mono, ui-monospace), monospace",
          fontSize: 11,
          letterSpacing: ".14em",
          color: "var(--txt4)",
        }}
      >
        IDENTITY
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          paddingTop: 10,
        }}
      >
        <label
          htmlFor={`short-name-${tenantId}`}
          style={{ fontSize: 13, color: "var(--txt3)" }}
        >
          Short name
        </label>

        {/*
          THE WIZARD'S WORDS, NOT THIS CARD'S — B208 ask 6 Q3. "It's the same
          field, the same operators and the same decision, so it gets one
          voice." Imported rather than retyped, which is the ruling's own
          instruction: two copies of a sentence drift, and the wizard's is the
          one the canvas now draws.
        */}
        {data.confirmed ? (
          <span style={{ fontSize: 12, color: "var(--accent)" }}>
            {SHORT_NAME_CONFIRMED_PILL}
          </span>
        ) : (
          <span style={{ fontSize: 12, color: "var(--txt4)" }}>
            {SHORT_NAME_SUGGESTED_PILL}
          </span>
        )}
      </div>

      {/*
        MI:2515 — the locked row. The name as a mono 14px/600, and the chip
        beside it at 12px `var(--txt3)`, in a flex row with the drawn 8px gap.

        IT REPLACES THE FIELD rather than sitting beside it: the canvas's
        `snEdit` is `!(lockN > 0)`, so the two are alternatives. What shipped
        left the field open and let the operator find out from a 409.
      */}
      {/*
        FOUR DRAWN ROWS — B208 ask 6's table. `row` is decided in
        `short-name-row-state.ts`, not here: the card used to test
        `statementCount > 0`, which cannot tell a lock that BINDS from one that
        has stood down, and those are now opposite rows.
      */}
      {row === "locked" ? (
        /*
          MI:2515 — the locked row. The name as a mono 14px/600, and the chip
          beside it at 12px `var(--txt3)`, in a flex row with the drawn 8px gap.

          IT REPLACES THE FIELD rather than sitting beside it: the canvas's
          `snEdit` is `!(lockN > 0)`, so the two are alternatives. What shipped
          left the field open and let the operator find out from a 409.
        */
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            paddingTop: 8,
          }}
        >
          <span
            style={{
              fontFamily: "var(--mono, ui-monospace), monospace",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {showing}
          </span>
          <span style={{ fontSize: 12, color: "var(--txt3)" }}>
            {lockedChip(data.statementCount)}
          </span>
        </div>
      ) : row === "rescue" ? (
        /*
          THE RESCUE ROW — B208 ask 6 Q1 (canvas: University of Nairobi).

          THE DEFECT THIS ANSWERS: a school whose lock binds and that never
          confirmed a name had the field replaced by a chip saying "Locked",
          so there was nothing to press — permanently. Student IDs and go-live
          stayed shut.

          NO FIELD AND NO FREE TEXT, because `inUse` is the only value the API
          will accept here, and ONE PRESS with no dialog, because confirming it
          changes nothing for any document already sent.
        */
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            paddingTop: 8,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontFamily: "var(--mono, ui-monospace), monospace",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {data.inUse}
          </span>
          <span style={{ fontSize: 12, color: "var(--warn)" }}>
            {RESCUE_CHIP}
          </span>
          <button
            type="button"
            disabled={confirm.isPending}
            onClick={() => void commit(data.inUse)}
            style={{
              border: "none",
              padding: "9px 16px",
              fontSize: 13,
              fontWeight: 600,
              cursor: confirm.isPending ? "default" : "pointer",
              background: confirm.isPending ? "var(--panel)" : "var(--accent)",
              color: confirm.isPending ? "var(--txt4)" : "#fff",
            }}
          >
            {shortNameUseLabel(data.inUse)}
          </button>
        </div>
      ) : (
        /*
          THE ORDINARY EDITABLE ROW, which the STOOD-DOWN state also uses — the
          difference there is the warn line below, not the control. B208: "the
          ordinary editable row (Suggested — check with the school · Use
          {derived} · Save)".
        */
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            paddingTop: 8,
          }}
        >
          <input
            id={`short-name-${tenantId}`}
            value={showing}
            maxLength={MAX}
            onChange={(event) => setDraft(event.target.value.toUpperCase())}
            aria-invalid={showsShapeRefusal ? true : undefined}
            style={{
              flex: "0 0 160px",
              // MI:8099 `snBrd` — the same predicate as the line below it, not
              // a second copy of the condition that can drift from it.
              border: `1px solid ${showsShapeRefusal ? "var(--neg)" : "var(--line-strong)"}`,
              background: "var(--panel)",
              color: "var(--txt)",
              padding: "8px 10px",
              fontFamily: "var(--mono, ui-monospace), monospace",
              fontSize: 14,
              letterSpacing: ".08em",
            }}
          />

          <button
            type="button"
            disabled={!armed || confirm.isPending}
            onClick={() => void commit(candidate)}
            style={{
              border: "none",
              padding: "9px 16px",
              fontSize: 13,
              fontWeight: 600,
              cursor: armed ? "pointer" : "default",
              background: armed ? "var(--accent)" : "var(--panel)",
              color: armed ? "#fff" : "var(--txt4)",
            }}
          >
            {/*
              "Use {short}", from the wizard's constants — B208 ask 6 Q3,
              "replacing the canvas's 'Confirm'". What shipped here was a
              hand-written Save/Confirm pair, which is the drift Q3 names.
            */}
            {shortNameUseLabel(candidate || data.derived)}
          </button>
        </div>
      )}

      {/*
        THE DRAWN REFUSAL LINE — B208 ask 6 Q4: "All three refusals render in
        the drawn line under the field. None go to a toast."

        THE SERVER'S SENTENCE COMES FIRST because it is the more specific one:
        shape is the only refusal this screen can compose itself, and if the
        write came back refused the operator needs to read why, not be told
        again what a short name looks like.
      */}
      {refused ? (
        <div
          role="alert"
          style={{ fontSize: 12, color: "var(--neg)", paddingTop: 8 }}
        >
          {refused}
        </div>
      ) : showsShapeRefusal ? (
        <div style={{ fontSize: 12, color: "var(--neg)", paddingTop: 8 }}>
          {/*
            THE CANVAS DRAWS TWO SHAPE MESSAGES, NOT ONE (MI:8097):
            `!inp ? "Enter a short name." : !/^[A-Z0-9]{2,20}$/… ? "Use 2–20…"`.
            A cleared field is told what is missing; a badly-typed one is told
            what the shape is. The lift collapsed both into the shape line, so
            clearing the box answered a question the operator had not asked.
          */}
          {candidate === "" ? SHORT_NAME_EMPTY : SHORT_NAME_SHAPE}
        </div>
      ) : null}

      {/*
        WHAT SITS UNDER THE ROW, which is three different things.

        On the STOOD-DOWN row the warn line REPLACES the help line, as ruled:
        the help line's advice ("set it before the first statement is issued")
        is advice this school can no longer take, so leaving both would tell it
        to do something impossible directly above the sentence explaining why.

        On the RESCUE row neither appears. The rescue line says what pressing
        does, and the help line's warning about "two reference prefixes in its
        history" is exactly what this press AVOIDS.
      */}
      {row === "stood-down" ? (
        <div
          style={{
            fontSize: 12,
            color: "var(--warn)",
            lineHeight: 1.6,
            paddingTop: 10,
          }}
        >
          {stoodDownLine(data.statementCount, data.inUse)}
        </div>
      ) : row === "rescue" ? (
        <div
          style={{
            fontSize: 12,
            color: "var(--txt2)",
            lineHeight: 1.6,
            paddingTop: 10,
          }}
        >
          {rescueLine(data.statementCount, data.inUse, school)}
        </div>
      ) : (
        <div
          style={{
            fontSize: 12,
            color: "var(--txt4)",
            lineHeight: 1.6,
            paddingTop: 10,
          }}
        >
          Used on statement references, receipts and reports, e.g.{" "}
          <span style={{ fontFamily: "var(--mono, ui-monospace), monospace" }}>
            RS-{showing || "—"}-202610
          </span>
          . Set it before the first statement is issued: each statement keeps
          the name it was issued under, so changing it later leaves a school
          with two reference prefixes in its history.
        </div>
      )}
    </section>
  )
}
