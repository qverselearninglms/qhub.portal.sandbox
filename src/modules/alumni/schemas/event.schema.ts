import { z } from "zod"

/**
 * The composer's payload — B219 §22.
 *
 * ===================================================================
 * THIS SCHEMA GUARDS THE SHAPE. THE SERVER OWNS THE SENTENCES.
 * ===================================================================
 * Every one of the composer's nine refusals is a sentence Design wrote, and the
 * server returns it with the field it belongs beside. Repeating those rules
 * here would put one sentence in two repositories, where a change to either is
 * a silent disagreement — and the console would then have two sources for the
 * same red text.
 *
 * So this schema checks only what the SERVER would reject as malformed: types,
 * and the two values `locationKind` can take. The red text under each field
 * comes from the server's `field` key.
 *
 * THE ONE EXCEPTION IS `title`, which is `.min(1)` here as well. An empty
 * composer should not make a request at all — and that is a different
 * judgement from the drawn refusal, which answers a title of SPACES.
 */
export const saveAnEventSchema = z.object({
  title: z.string().min(1),

  /** ISO, composed by the date and time controls together. */
  startsAt: z.string().min(1),
  endsAt: z.string().nullable(),

  locationKind: z.enum(["IN_PERSON", "ONLINE"]),
  venue: z.string().nullable(),
  link: z.string().nullable(),

  /** The drawn textarea stops at 600. */
  description: z.string().max(600).nullable(),

  limited: z.boolean(),
  capacity: z.number().int().min(0).nullable(),

  paid: z.boolean(),
  price: z.number().int().min(0).nullable(),
  memberPrice: z.number().int().min(0).nullable(),

  /**
   * WHICH BUTTON THE OFFICER PRESSED, sent explicitly.
   *
   * The composer draws two — "Save as draft" and "Publish" — and the server
   * requires the key: a missing one would read as false and save a draft an
   * officer meant to publish.
   */
  publish: z.boolean(),
})

export type SaveAnEventDto = z.infer<typeof saveAnEventSchema>

/**
 * The school's own transcript and certificate fees.
 *
 * THE FLOOR IS NOT HERE. "Each fee has to be at least ₦500." is the server's
 * sentence and the server re-applies the floor on READ, because `settings.value`
 * is an unshaped text column other paths can reach. A copy of 500 in this file
 * would be a second place to forget.
 */
export const setRequestFeesSchema = z.object({
  transcript: z.number().int().min(0).nullable(),
  certificate: z.number().int().min(0).nullable(),
})

export type SetRequestFeesDto = z.infer<typeof setRequestFeesSchema>
