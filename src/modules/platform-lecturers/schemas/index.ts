import { z } from "zod"

import { TITLE_OPTIONS } from "@/modules/platform-lecturers/drawn"

/**
 * What the console sends when it invites a lecturer — B139 §6d.
 *
 * ===================================================================
 * NARROWER THAN THE SERVER, AND DELIBERATELY SILENT
 * ===================================================================
 * `TenantLecturerService` validates with the registry's OWN request class,
 * inside the tenant connection, which is where `exists:departments,id` and the
 * three account lookups can actually be asked. This schema is the smaller job
 * of not sending a body the API will certainly refuse.
 *
 * NO CUSTOM MESSAGES, on purpose. §6d's five pre-flight refusals (`drawn.ts`)
 * run before any of this, so a message here could only be seen if one of them
 * were deleted — and it would be a sentence Design never wrote.
 *
 * ===================================================================
 * THE BOUNDS MATCH THE COLUMNS THEY MIRROR
 * ===================================================================
 * Read off `InviteLecturerRequest::rules()`: `fullName` and `email` are
 * `max:200`, `staffNumber` is `max:30`, `designation` is `max:100`, and the
 * two name halves are `max:100`. A bound here the server did not share would
 * refuse something the API accepts, which is worse than no bound at all.
 *
 * ===================================================================
 * `title` IS A KEY FROM B124's CLOSED LIST
 * ===================================================================
 * The enum is built from `TITLE_OPTIONS` rather than written out, so the
 * select and the wire cannot drift: adding an option there makes it sendable
 * here, and nothing else can be sent. The API holds the same list as
 * `Rule::in(LecturerTitles::keys())` — this is the client half of the same
 * rule, not its only enforcement.
 */

const TITLE_KEYS = TITLE_OPTIONS.map((option) => option.key)

export const inviteLecturerSchema = z.object({
  /*
   * A TUPLE-TYPED ENUM FROM A DERIVED ARRAY. `z.enum` needs a non-empty tuple
   * and `.map()` gives `string[]`, so the cast is what carries the five values
   * through — the alternative is a second hand-written list, which is the one
   * thing this is here to avoid.
   */
  title: z.enum(TITLE_KEYS as [string, ...string[]]),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().min(1).max(200),
  staffNumber: z.string().trim().min(1).max(30),
  designation: z.string().trim().min(1).max(100),
  departmentId: z.number().int().positive(),
})
