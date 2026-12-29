import apiClient from "@/lib/clients/apiClient"

import type { PublicForm } from "./types"

/**
 * THE SCHOOL'S PUBLISHED ADMISSION APPLICATION, FOR A SIGNED-IN APPLICANT.
 *
 * B209 §5 stage 4: "render the school's published application inside the
 * signed-in shell".
 *
 * ===================================================================
 * ⚠ WHY THIS IS NOT `public-form.server.ts` WITH A `kind` ARGUMENT
 * ===================================================================
 * B213 §1A: "the application never answers a public address". The registration
 * form is read tokenless from `/registration-form/{slug}`, which a student
 * with no account reaches; the application is read from inside the portal by
 * somebody signed in to this school. Threading a kind through the public read
 * would give every school a second public application address, which is
 * option (B) of §1A and is explicitly refused.
 *
 * So the two reads are deliberately separate modules rather than one with a
 * parameter — the difference is not which row they fetch, it is who may ask.
 *
 * ===================================================================
 * THE SAME PAYLOAD, SO THE SAME RENDERER DRAWS IT
 * ===================================================================
 * `PublicForm` unchanged: the four states, the two dates, the help address,
 * and the questions only when open. The renderer reads `kind` off it and
 * already draws "Submit application", no fee box, and the admissions-office
 * wording — which is the point of §5's one form builder.
 */

/** Sent with the applicant's own token; the route is behind `auth:api`. */
const AUTH = { access_token: true } as const

/**
 * ⚠ ANSWERS A FORM, NEVER A 404.
 *
 * A school that has not built an application answers `NOT_PUBLISHED`, which is
 * a published fact with drawn copy. The public read's `not-found` branch has no
 * counterpart here: the address is the portal's own and the applicant is
 * already signed in to this school, so "no form at this address" is not a
 * question that can arise.
 */
export async function fetchApplicantForm(): Promise<PublicForm> {
  const answer = await apiClient.get<{ data: PublicForm }>(
    "/admissions/applications/form",
    AUTH
  )

  return answer.data
}

/** The query key, scoped so it cannot answer for another school's session. */
export const applicantFormKey = ["admission", "application-form"] as const
