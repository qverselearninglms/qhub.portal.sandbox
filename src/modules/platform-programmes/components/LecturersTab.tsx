"use client"

import { envelopeMessage } from "@/lib/api-error"
import { useTenantDirectory } from "@/modules/platform-operations/hooks/use-operations"
import {
  ADD_A_LECTURER_LINK,
  lecturerDepartment,
  lecturerFigure,
  lecturerSubLineSegments,
  lecturerTeaching,
  lecturerUnitTone,
} from "@/modules/platform-programmes/components/programme-lecturers"

/**
 * LECTURERS & TEACHING LOAD — the second tab of `Programmes.dc.html`
 * (markup `:126-131`, view model `:233-234`).
 *
 * ===================================================================
 * THE SECOND COLUMN IS A CARD, NOT A FORM — B109 §1
 * ===================================================================
 * The drawn tab was two columns: this load table, and an "Add a lecturer"
 * panel that created a staff account with the Lecturer role and sent an
 * invitation. It was held because it had no console endpoint —
 * `LecturerController::store` and the invitation controller are TENANT routes
 * and the platform routes carry neither.
 *
 * B109 §1 settles it: creating and inviting STAY on the tenant
 * (`lecturers.manage`), and the form is replaced by a read-only "Adding
 * lecturers" card that says where the school does it. So the column is filled
 * by an explanation rather than by a control whose submit has nothing to
 * call.
 *
 * EVERY FIGURE IS THE SERVER'S. The directory answers `teachingCount`,
 * `teachingCodes`, `teachingUnits` (summed over DISTINCT courses — a lecturer
 * on two offerings of one course teaches its units once) and `coordinating`.
 * Nothing here recomputes a sum.
 *
 * GATED ON `tenant_data.read`, not `programmes.read`. Reaching inside a
 * school's records is deliberately a different grant from managing the
 * school: ONBOARDING and SUPPORT hold both, READ_ONLY holds only the
 * programme read. So an account that can open this tab can legitimately be
 * refused its contents, which is why the refusal is drawn rather than left as
 * an empty table.
 */

/** `:129` and `:130` — one template for the header and the rows. */
const GRID = {
  display: "grid",
  gridTemplateColumns:
    "minmax(0,1.4fr) minmax(0,1.2fr) 70px 64px minmax(0,1.6fr)",
  columnGap: 10,
} as const

const MONO = { fontFamily: "var(--font-geist-mono), monospace" } as const

export function LecturersTab({
  tenantId,
  onOpenLecturers,
}: {
  tenantId?: number
  /** For B109 §1's card, which names the school. */
  /**
   * Switch the institution drawer to its Lecturers tab — B144 §B1's link.
   *
   * ABSENT ON THE STANDALONE MOUNT, where there is no drawer and so no tab to
   * switch to, and the sentence is drawn as plain guidance instead.
   */
  onOpenLecturers?: () => void
}) {
  const school = tenantId ?? null
  const directory = useTenantDirectory(school ?? 0, { kind: "lecturers" })

  if (school === null) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)", padding: "28px 2px" }}>
        Choose an institution to see its lecturers.
      </div>
    )
  }

  /* `:27` — the screen's own loading line. */
  if (directory.isPending) {
    return (
      <div
        style={{
          padding: 60,
          textAlign: "center",
          fontSize: 13,
          color: "var(--txt3)",
        }}
      >
        Loading…
      </div>
    )
  }

  /*
   * TWO WAYS THIS READ FAILS, AND BOTH ARE DRAWN.
   *
   * A refused or broken request throws, and the endpoint ALSO answers 200 with
   * an `error` string when the institution's own database could not be read —
   * deliberately, so one broken school does not take the directory down for
   * the one being viewed. A caller that only checked `isError` would draw an
   * empty table over a failure and assert the school has no lecturers.
   */
  const refusal = directory.isError
    ? envelopeMessage(
        directory.error,
        "This institution's lecturers could not be read."
      )
    : (directory.data?.error ?? null)

  if (refusal !== null) {
    return (
      <div style={{ fontSize: 13, color: "var(--neg)", padding: "28px 2px" }}>
        {refusal}
      </div>
    )
  }

  const rows = directory.data?.data ?? []

  return (
    /*
      `:127` — the row, now holding ONE column: B144 §B1 deleted the card that
      filled the second, so the assignments table takes the width.
    */
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        marginTop: 16,
        alignItems: "flex-start",
      }}
    >
      <div
        style={{
          flex: "999 1 560px",
          minWidth: 0,
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "16px 18px",
        }}
      >
        <div
          style={{
            ...GRID,
            padding: "4px 2px 8px",
            borderBottom: "1px solid var(--line-strong)",
            fontSize: 10,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          <div>LECTURER</div>
          <div>DEPARTMENT</div>
          <div>COURSES</div>
          <div>UNITS</div>
          <div>TEACHING</div>
        </div>

        {rows.map((person) => (
          <div
            key={person.id}
            style={{
              ...GRID,
              alignItems: "center",
              padding: "9px 2px",
              borderBottom: "1px solid var(--line)",
              fontSize: 12.5,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 500 }}>{person.name}</div>
              <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                {/*
                  B109 §1 — THE STAFF NUMBER IS ITS OWN MONO SEGMENT. The
                  separators stay outside the mono run: the canvas puts
                  " · " inside it (`staff: " · " + …`), which sets a middle
                  dot in a monospace face for no reason anyone can see, and
                  keeping them out lets the segments join uniformly.
                */}
                {lecturerSubLineSegments(person).map((segment, index) => (
                  <span key={segment.text}>
                    {index === 0 ? "" : " · "}
                    <span style={segment.mono ? MONO : undefined}>
                      {segment.text}
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <div style={{ color: "var(--txt2)" }}>
              {lecturerDepartment(person)}
            </div>
            <div style={MONO}>{lecturerFigure(person.teachingCount)}</div>
            <div
              style={{
                ...MONO,
                color: lecturerUnitTone(person.teachingUnits),
              }}
            >
              {lecturerFigure(person.teachingUnits)}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt3)", minWidth: 0 }}>
              {lecturerTeaching(person)}
            </div>
          </div>
        ))}

        {/*
          NOT A DRAWN STATE. The canvas has no empty table — its fixture always
          seeds nine lecturers — but a school that has configured none is an
          ordinary thing in production, and an empty table under a header
          asserts nothing at all. Worded from the footnote below, which already
          says what a lecturer IS on this screen.
        */}
        {rows.length === 0 ? (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt4)",
              padding: "14px 2px",
            }}
          >
            No staff accounts hold the Lecturer role yet.
          </div>
        ) : null}

        {/* `:131` — verbatim. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 10 }}>
          Units turn amber above 18 per session. Lecturers are the school&apos;s
          staff accounts with the Lecturer role.
        </div>

        {/*
          B144 §B1's link, in the footnote's own treatment — see
          `ADD_A_LECTURER_LINK` for why it sits here and why it is a button
          only on the mount that has a tab to switch to.
        */}
        {onOpenLecturers === undefined ? (
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
            {ADD_A_LECTURER_LINK}
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenLecturers}
            style={{
              fontSize: 11.5,
              marginTop: 6,
              color: "var(--accent)",
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {ADD_A_LECTURER_LINK}
          </button>
        )}
      </div>
    </div>
  )
}
