import { z } from "zod"

import { PROGRAMME_STATUSES } from "@/modules/platform-programmes/types"

/**
 * What the console sends when it writes a programme — S8.15.
 *
 * THE SERVER IS THE RULEBOOK, not this. `ProgrammeRules` holds the real
 * list — the per-school unique name, the coordinator's role, the `exists:`
 * checks that can only run inside the institution's own database — and the
 * console's endpoints apply it there. These schemas are the narrower job of
 * not sending obvious nonsense, and of keeping the drawn bounds in front of
 * the operator rather than behind a round trip.
 *
 * SO WHERE THEY OVERLAP, THEY MATCH DELIBERATELY. The duration is 1-6
 * because the drawn select offers exactly six options and the server refuses
 * a seventh; the capacity floor is 0 because 0 means "admitting nobody" and
 * is a real instruction. A bound here that the server does not share would
 * refuse something the API accepts, which is worse than no bound at all.
 */

const code = z
  .string()
  .trim()
  .min(1, "A programme needs a code.")
  .max(20, "A programme code is at most 20 characters.")

const name = z
  .string()
  .trim()
  .min(1, "A programme needs a name.")
  .max(200, "A programme name is at most 200 characters.")

/**
 * 1-6, matching the drawn select and the server.
 *
 * NOT `min(1)` ALONE, which is what the institution portal's own form has —
 * it accepts a duration the API refuses, and an operator only finds out on
 * submit. Recorded in the backlog; the console does not repeat it.
 */
const durationYears = z
  .number()
  .int("A duration is a whole number of years.")
  .min(1, "A programme runs for at least one year.")
  .max(6, "A programme runs for at most six years.")

/**
 * NULL IS "NO CEILING" AND 0 IS "ADMITTING NOBODY", and the two must stay
 * distinguishable all the way to the column. A schema that coerced null to 0
 * would turn "we have not set a cap" into "admit nobody".
 */
const intakeCapacity = z
  .number()
  .int("A capacity is a whole number.")
  .min(0, "A capacity cannot be negative.")
  .nullable()

export const createProgrammeSchema = z.object({
  name,
  code,
  degreeType: z.string().trim().min(1).max(30),
  durationYears,
  minCreditUnits: z.number().int().min(0),
  departmentId: z.number().int().nullable().optional(),
  academicUnitId: z.number().int().nullable().optional(),
  programCategory: z.string().optional(),
  studyMode: z.string().optional(),
  deliveryMode: z.string().optional(),
  intakeCapacity: intakeCapacity.optional(),
  coordinatorUserId: z.number().int().nullable().optional(),
  isCohortBased: z.boolean().optional(),
})

/**
 * EVERY FIELD OPTIONAL, which is what a PATCH means — and the server agrees:
 * its update rules are `sometimes`, so an absent key leaves the column alone
 * while an explicit null CLEARS it. A schema that filled in defaults here
 * would turn a one-field edit into a whole-record overwrite.
 */
export const updateProgrammeSchema = createProgrammeSchema.partial()

export const moveProgrammeStatusSchema = z.object({
  status: z.enum(PROGRAMME_STATUSES),
})

/**
 * The refusal codes these endpoints answer with, and the only ones a surface
 * should recognise — read off the shipped services rather than guessed.
 *
 * `INVALID_STATE_TRANSITION` is the state-machine trait's, not the programme
 * service's, which is why it does not carry a `PROGRAMME_` prefix like its
 * neighbours. That asymmetry is in the server and copying it here is correct;
 * inventing a tidier name would mean recognising a code nothing sends.
 */
export const PROGRAMME_REFUSAL_CODES = [
  "INVALID_STATE_TRANSITION",
  "PROGRAMME_NOT_READY",
  "PROGRAMME_NOT_A_DRAFT",
  "PROGRAMME_IN_USE",
  "PROGRAMME_LEVELS_IN_USE",
  /* B107 ruling 4 — `ProgrammeCohortGuard`'s own value, read from the source. */
  "PROGRAMME_COURSES_OFF_FIRST_LEVEL",
  /*
   * `ProgrammeLifecycleService::REFUSED_ARCHIVED`. The guard has shipped since
   * B107 and this list did not know about it — a refusal whose code the
   * surface does not recognise still shows the server's words, so nothing was
   * visibly broken, which is exactly why it was easy to miss.
   */
  "PROGRAMME_ARCHIVED",
] as const

export type ProgrammeRefusalCode = (typeof PROGRAMME_REFUSAL_CODES)[number]
