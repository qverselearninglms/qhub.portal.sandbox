import apiClient from "@/lib/clients/apiClient"
import {
  INVITED_DESIGNATION,
  STAFF_NUMBER_MAX,
} from "@/modules/platform-lecturers/drawn"
import { inviteLecturerSchema } from "@/modules/platform-lecturers/schemas"
import type {
  AddLecturerForm,
  InviteOutcome,
} from "@/modules/platform-lecturers/types"

/**
 * The console's one lecturer write — B139 §6d.
 *
 * ===================================================================
 * THE GRANT IS `institutions.update`, NOT A LECTURER GRANT
 * ===================================================================
 * `routes/api/platform.php` puts this behind `institutions.update` plus
 * `throttle:staff-invite`. The console has no `lecturers.*` family — that one
 * is the SCHOOL's, held by its own admins — and inviting a school's first
 * lecturer is part of configuring that school, which is what
 * `institutions.update` already names. OWNER and Onboarding hold it.
 *
 * The department options the card needs come from a DIFFERENT grant
 * (`programmes.read`, through the programmes service). Onboarding holds both,
 * so no operator who can invite is left with an empty select.
 *
 * ===================================================================
 * `designation` AND `fullName` ARE NOT COLLECTED
 * ===================================================================
 * Both are required by `InviteLecturerRequest`; §6d draws neither. The
 * designation is the canvas's own `rank` for an invited lecturer. `fullName`
 * is the registry modal's single name box, and this card draws the split, so
 * the two halves travel in `firstName`/`lastName` — which the API prefers
 * ("an explicit firstName/lastName overrides its half") — and `fullName`
 * carries the same two words joined, which is the value `splitName` would
 * have produced from them anyway.
 *
 * NO TITLE IN `fullName`. It travels in its own field now, and a title inside
 * the name would be stored as part of the given name: `splitName`'s own
 * docblock says "Dr. Amina Bello" is first "Dr. Amina", last "Bello".
 *
 * ===================================================================
 * `async` SO A SCHEMA REFUSAL IS A REJECTION
 * ===================================================================
 * The parse runs before the request, which is the point of it — but in a plain
 * arrow it throws SYNCHRONOUSLY, past any `.catch()` the caller attached to
 * the returned promise. The two services beside this one carry the same note.
 */

const AUTH = { access_token: true } as const

export const platformLecturersService = {
  invite: async (
    tenantId: number,
    form: AddLecturerForm
  ): Promise<InviteOutcome> => {
    const firstName = form.firstName.trim()
    const lastName = form.lastName.trim()

    const body = inviteLecturerSchema.parse({
      title: form.title,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      email: form.email.trim(),
      staffNumber: form.staffNumber.trim().slice(0, STAFF_NUMBER_MAX),
      designation: INVITED_DESIGNATION,
      departmentId: form.departmentId,
    })

    return apiClient
      .post<{
        data: InviteOutcome
      }>(`/platform/tenants/${tenantId}/lecturers/invitations`, body, AUTH)
      .then((answer) => answer.data)
  },
}
