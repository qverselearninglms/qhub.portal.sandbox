import { z } from "zod"

/**
 * What the console sends when it writes a school's structure — B139 §6b.
 *
 * ===================================================================
 * NARROWER THAN THE SERVER, AND DELIBERATELY SILENT
 * ===================================================================
 * `TenantStructureService` validates with the school portal's OWN request
 * classes, inside the tenant connection, which is where `unique:` and
 * `exists:` can actually be asked. These schemas are the smaller job of not
 * sending a body the API will certainly refuse.
 *
 * NO CUSTOM MESSAGES, on purpose. §6b's five pre-flight refusals
 * (`drawn.ts`) run before any of this, so a message here could only be seen
 * if one of them were deleted — and it would be a sentence Design never
 * wrote. The bounds are what matter; the words are not ours.
 *
 * ===================================================================
 * THE BOUNDS MATCH THE COLUMNS THEY MIRROR
 * ===================================================================
 * `name` is `max:200` on both requests; `code` is `max:10` on both. A bound
 * here the server did not share would refuse something the API accepts, which
 * is worse than no bound at all.
 *
 * ===================================================================
 * `code` NOW HAS ITS FLOOR BACK, BECAUSE B142 §2 DREW THE SENTENCE
 * ===================================================================
 * This block used to say `code` deliberately had no `min(1)`: there was no
 * drawn refusal in front of it, so a client-side floor would have thrown a
 * ZodError with no sentence and the add row would have fallen back to "That
 * change did not save." for a field the operator could see was empty. The
 * blank code travelled instead, and the server's own English came back.
 *
 * That reasoning expired with B142 §2, which draws "Add a code." and "Keep
 * the code to 10 characters or fewer.". `codeRefusal()` runs those before any
 * request is made, so the floor here is never what speaks — exactly the
 * position `name` has always been in, and for the same reason.
 *
 * SO THE SERVER'S ENGLISH NO LONGER REACHES THE OPERATOR on this row, which
 * is what §3's last line requires: "No server English reaches the operator.
 * Every 422 on these rows maps to a drawn sentence."
 */

/**
 * `max:10` on both columns — the only bound the code has.
 *
 * EXPORTED SO THE BOX CARRIES IT TOO. The add rows' code inputs take this as
 * their `maxLength`, which is what stops an eleventh character ever reaching
 * the schema: a `.max()` refusal here throws a ZodError with no sentence in
 * it, and the add row would then fall back to "That change did not save."
 */
export const STRUCTURE_CODE_MAX = 10

const name = z.string().trim().min(1).max(200)

const code = z.string().trim().min(1).max(STRUCTURE_CODE_MAX)

export const createFacultySchema = z.object({ name, code })

export const createDepartmentSchema = z.object({
  facultyId: z.number().int().positive(),
  name,
  code,
})

/**
 * The toggle's body.
 *
 * A BOOLEAN AND NEVER AN ABSENT KEY. The controller refuses anything that is
 * not one of the values `boolean()` understands, precisely so that "turn this
 * off" and "you did not say" are not the same request — so a client that sent
 * `{}` would earn a 422 it could not explain.
 */
export const setDepartmentActiveSchema = z.object({ isActive: z.boolean() })

/**
 * The one typed refusal these endpoints answer with, read off the shipped
 * `TenantStructureRefused` rather than guessed.
 *
 * ITS SENTENCE IS NOT HERE. The envelope carries "A faculty with departments
 * can't be removed." in `message`, and the surface renders that. The code is
 * listed so a caller can tell this 409 apart from a 422 without reading the
 * words — not so a second copy of the sentence can be composed from it.
 */
export const STRUCTURE_REFUSAL_CODES = ["FACULTY_HAS_DEPARTMENTS"] as const

export type StructureRefusalCode = (typeof STRUCTURE_REFUSAL_CODES)[number]
