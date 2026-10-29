"use client"

import { useState } from "react"
import { toast } from "sonner"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import {
  ADD_LECTURER_PURPOSE,
  ADD_LECTURER_TITLE,
  DEFAULT_TITLE_KEY,
  DEPARTMENT_PLACEHOLDER,
  FIRST_NAME_PLACEHOLDER,
  LAST_NAME_PLACEHOLDER,
  SEND_INVITE,
  STAFF_NUMBER_MAX,
  STAFF_NUMBER_PLACEHOLDER,
  TITLE_OPTIONS,
  WORK_EMAIL_PLACEHOLDER,
  addLecturerNote,
  addLecturerRefusal,
  inviteOutcome,
  refusalFor,
} from "@/modules/platform-lecturers/drawn"
import { useInviteLecturer } from "@/modules/platform-lecturers/hooks/use-invite-lecturer"
import { useTenantDepartments } from "@/modules/platform-programmes/hooks/use-platform-programmes"

/**
 * THE CONSOLE'S "Add lecturer" — B139 §6d, `Programmes.dc.html:160-176`.
 *
 * ===================================================================
 * WHY IT IS HERE AND NOT ON THE PROGRAMMES SCREEN
 * ===================================================================
 * The canvas draws it on Programmes → "Lecturers & teaching load", beside
 * that screen's own staff table. §6d's ruling puts it on the CONSOLE: "a
 * platform-host 'Add lecturer' in the drawer's Lecturers tab". So the card is
 * the canvas's and its destination is the ruling's — which is also where the
 * console already draws a school's teaching staff, so the invite sits above
 * the table it adds a row to.
 *
 * ===================================================================
 * THE CARD IS WITHHELD, NOT DISABLED, WITHOUT THE GRANT
 * ===================================================================
 * The route is behind `institutions.update`. §6d draws no refusal for an
 * operator who lacks it, and B143 §4 states the posture for exactly this
 * case: with no write grant "no write control is offered, so no write 403 is
 * reachable from the UI". A disabled card would be a drawn affordance that
 * cannot act, and an invented refusal sentence would be copy authored here.
 * The Teaching staff table below is a separate read and is unaffected.
 *
 * ===================================================================
 * NO GO-LIVE GATE, BECAUSE §6d DRAWS A SENTENCE INSTEAD OF ONE
 * ===================================================================
 * §6e makes the console read-only on a running school's admission list and
 * form; §6d says nothing of the kind about lecturers, and the route carries no
 * such gate. What it draws instead is the note beside the button — "After
 * go-live, {short} adds its own lecturers in its portal." — which tells the
 * operator what changes without taking the control away. Adding a gate the
 * ruling does not name would be the surface deciding a policy.
 */
export function AddLecturerCard({
  tenantId,
  shortName,
}: {
  tenantId: number
  shortName: string
}) {
  const { can } = usePlatformPermissions()

  const [title, setTitle] = useState<string>(DEFAULT_TITLE_KEY)
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [staffNumber, setStaffNumber] = useState("")
  const [department, setDepartment] = useState("")
  const [error, setError] = useState<string | null>(null)

  const departments = useTenantDepartments(tenantId)
  const invite = useInviteLecturer(tenantId)

  if (!can("institutions.update")) return null

  /*
   * `:342` — ACTIVE DEPARTMENTS ONLY, which is the canvas's own filter and is
   * what makes the select agree with the Faculties tab: an inactive department
   * "stays on its programmes but can't be chosen for new ones", and a lecturer
   * being invited is a new choice.
   */
  const options = (departments.data ?? []).filter((row) => row.isActive)

  const pending = invite.isPending

  /** Any keystroke clears the slot: the sentence was about the old value. */
  const typed =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setError(null)
    }

  const submit = () => {
    const form = {
      title,
      firstName,
      lastName,
      email,
      staffNumber,
      departmentId: department === "" ? null : Number(department),
    }

    const refusal = addLecturerRefusal(form)

    if (refusal !== null) {
      setError(refusal)

      return
    }

    invite.mutate(form, {
      onSuccess: (outcome) => {
        /*
         * `:348` — the names and the address clear; the TITLE and the
         * DEPARTMENT stay, which is the canvas's own reset (`{ title: N2.title
         * || "Dr.", first: "", last: "", email: "", staff: "", deptId:
         * N2.deptId }`). A run of lecturers in one department is typed without
         * re-picking it, and the staff number clears because it is unique —
         * a left-behind one is the next invite's refusal.
         */
        setFirstName("")
        setLastName("")
        setEmail("")
        setStaffNumber("")
        setError(null)

        /*
         * THE ACCOUNT EXISTS EITHER WAY, so neither branch is an error toast.
         * The verdict is `inviteOutcome`'s rather than this markup's, so it
         * can be asserted without rendering the card — its docblock carries
         * the reasoning.
         */
        const said = inviteOutcome(outcome.lecturer.email, outcome.emailed)

        toast[said.tone](said.text)
      },
      /* `:174` — the card's own slot, which is where the canvas puts it. */
      onError: (failure) => setError(refusalFor(failure)),
    })
  }

  return (
    <div style={CARD}>
      {/* `:162`, `:163` */}
      <div style={{ fontSize: 14, fontWeight: 600 }}>{ADD_LECTURER_TITLE}</div>
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        {ADD_LECTURER_PURPOSE}
      </div>

      {/* `:164-168` — title, first, last. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "110px minmax(0,1fr) minmax(0,1fr)",
          gap: 8,
          marginTop: 12,
        }}
      >
        <select
          value={title}
          onChange={(event) => typed(setTitle)(event.target.value)}
          aria-label={TITLE_LABEL}
          style={SELECT}
        >
          {TITLE_OPTIONS.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>

        <input
          value={firstName}
          onChange={(event) => typed(setFirstName)(event.target.value)}
          placeholder={FIRST_NAME_PLACEHOLDER}
          aria-label={FIRST_NAME_PLACEHOLDER}
          style={FIELD}
        />

        <input
          value={lastName}
          onChange={(event) => typed(setLastName)(event.target.value)}
          placeholder={LAST_NAME_PLACEHOLDER}
          aria-label={LAST_NAME_PLACEHOLDER}
          style={FIELD}
        />
      </div>

      {/* `:169-173` — email, staff number, department. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1.3fr) minmax(0,0.8fr) minmax(0,1fr)",
          gap: 8,
          marginTop: 8,
        }}
      >
        <input
          value={email}
          onChange={(event) => typed(setEmail)(event.target.value)}
          placeholder={WORK_EMAIL_PLACEHOLDER}
          aria-label={WORK_EMAIL_PLACEHOLDER}
          style={FIELD}
        />

        {/*
          `:171` — mono, because a staff number is a reference somebody reads
          back character by character. `maxLength` is the API's own `max:30`,
          so an over-long paste cannot reach a 422 this card could prevent.
        */}
        <input
          value={staffNumber}
          onChange={(event) => typed(setStaffNumber)(event.target.value)}
          maxLength={STAFF_NUMBER_MAX}
          placeholder={STAFF_NUMBER_PLACEHOLDER}
          aria-label={STAFF_NUMBER_PLACEHOLDER}
          style={{ ...FIELD, ...MONO }}
        />

        <select
          value={department}
          onChange={(event) => typed(setDepartment)(event.target.value)}
          aria-label={DEPARTMENT_PLACEHOLDER}
          style={SELECT}
        >
          {/* `:342` — the empty option IS the select's label. */}
          <option value="">{DEPARTMENT_PLACEHOLDER}</option>
          {options.map((row) => (
            <option key={row.id} value={String(row.id)}>
              {row.name}
            </option>
          ))}
        </select>
      </div>

      {/* `:174` — one slot, one sentence. */}
      {error !== null ? (
        <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>
          {error}
        </div>
      ) : null}

      {/* `:175` */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 12,
        }}
      >
        <button
          type="button"
          disabled={pending}
          onClick={submit}
          style={{
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 500,
            padding: "9px 16px",
            borderRadius: 10,
            border: "none",
            fontFamily: "inherit",
            cursor: pending ? "default" : "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {SEND_INVITE}
        </button>

        <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          {addLecturerNote(shortName)}
        </span>
      </div>
    </div>
  )
}

/** `:161` — the card's own face, the console's standard one. */
const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "16px 18px",
  marginBottom: 16,
}

/**
 * `:166` — the typed boxes.
 *
 * NO INLINE `outline: none`, although the canvas has one on every field. The
 * ring is the sheet's — "2px accent outline, 2px offset", bundle 65 ruling #8
 * — and an inline outline beats it outright. The Students tab's search box
 * carries the same correction and says so.
 */
const FIELD: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "8px 11px",
  fontSize: 13,
  color: "var(--txt)",
  /* The canvas's own `input, select { font-family: Geist }`, inherited here. */
  fontFamily: "inherit",
  minWidth: 0,
}

/** `:165` — the two selects, which the canvas pads slightly tighter. */
const SELECT: React.CSSProperties = { ...FIELD, padding: "8px 9px" }

/** `:171` — the staff number alone. */
const MONO: React.CSSProperties = {
  fontFamily: "'Geist Mono', monospace",
  fontSize: 12.5,
}

/**
 * AUTHORED — the Title select's accessible name.
 *
 * The canvas gives it no visible label and no placeholder (it opens on "Dr."),
 * so a screen reader would announce an unnamed select between two named boxes.
 * One word, and it is the field's own noun, which is the narrowest thing that
 * closes the hole. Owed a drawing with the rest of the card's labels.
 */
const TITLE_LABEL = "Title"
