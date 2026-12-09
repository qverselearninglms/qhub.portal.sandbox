# Open asks

Questions the portal could not answer from a canvas, a handoff or the server.
Each one names what was shipped in the meantime, so nothing is blocked waiting
for an answer and nothing silently invents one.

The convention is `qverse_app/DESIGN_ASKS.md`'s. That register is scoped to the
Qverse **app** lift ("Raised against `qhub_handoff/b191/Qverse App.dc.html`"),
so portal questions open here instead of being filed under it.

---

## 1 · A payment step the school does not charge has no drawn state

**For:** Claude Design

An application fee and an acceptance fee are **not compulsory**. polynek — the
first live school — charges neither, and nothing in the product can create
those rows: the platform console serves `fee-types` read-only and
`ContractFeeProvisioner` materialises only the three contract families
(`reg`, `acc`, `tui`). A school with no application fee is configured, not
half-configured.

Until now the hub could not tell that apart from a debt. `*_payment_status` is
derived from the payer's invoices, no fee means no invoice, and
`paymentStatus(null)` returns `'unpaid'` — byte-identical to "charged and
owed". An applicant at polynek was parked on step 0 behind a Pay button whose
amount rendered `—`, and the application form behind it never opened. That is
the defect this ask comes out of, reported from outside the team.

### What shipped in the meantime

`GET /admission/student` now carries `application_fee_charged`,
`acceptance_fee_charged` and `tuition_fee_charged` (backend `07b61084`), each
answered by the resolution the till bills against. `deriveStep` treats a
not-charged stage as **already satisfied** and the stepper walks past it
(`5995949`).

**No new visual was invented.** `enabledStepKeys` is untouched, so the step
indicator still draws the stage and it renders in whatever done state it
already has. The two alternatives were both design decisions, so neither was
taken:

- _Dropping the chip_ — the indicator would have a different number of steps
  at one school than another. That is a layout change.
- _New copy on the chip_ — "Not required", "Included", "Waived", "Not
  charged". Each of those says something slightly different to an applicant
  and none of them is drawn anywhere.

### The questions

1. **Should a not-charged step read differently from a paid one?** Today both
   draw as done. "Done" is defensible — there is nothing for the applicant to
   do either way — but it does tell them they completed a payment they never
   made.

2. **If it should differ, is it a label, a tone, or an icon?** The chip has a
   done state already; this would be a fourth state beside pending / current /
   done, and it applies to three of the six steps.

3. **Does the applicant need any explanation at all?** A school that charges
   no application fee has applicants who never expected one, so the honest
   answer may be "say nothing, show the form". That is close to what shipped.

4. **Does the same treatment apply to a stage this build's step config
   disables?** `deriveStep` has treated those as satisfied since before this
   change, with the same silent-done result, so a ruling here probably
   covers both — worth saying explicitly either way.

---

## 2 · The "This week" card has no data source left

**For:** Claude Design

The student home card headed **This week** read
`GET /calendar/events/my/upcoming`. That route no longer exists:
`3b4a9a0a refactor: remove the Moodle integration` deleted
`routes/api/calendar.php`, because the service behind it was a read-only view
over `MoodleSyncCalendarEvent` — and the mirror never produced a row, so the
family had been answering `{"data":[]}` for its whole life before it began to 404. There is no `calendar` prefix in `routes/api.php` now.

So the card has never shown a real event, and since the withdrawal it has been
showing an error.

### What shipped in the meantime

`studentScheduleApi.upcomingEvents()` answers an empty array without calling
anything, so the card draws its **drawn empty state** instead of a failed
state with a Retry that fires another 404 on every press. That is strictly
better than what was live, and it is deliberately not a repoint.

The same withdrawal silenced six calls in `timetable.service.ts`, behind
`/student/timetable`, `/student/timetable/calendar`,
`/student/timetable/upcoming`, `/admin/calendar` and the event-visibility
toggle. All are `KEEP` in `lib/legacy/routeMap.ts` with the reason "the
student/institution timetable has no drawn view", so they are reachable pages
with nothing to show.

### The questions

1. **Does the "This week" card stay?** It has shown nothing for its whole
   existence. Withdrawing it is a layout change to the student home, which is
   why it was not done here.

2. **If it stays, what feeds it?** Two live candidates exist and they mean
   different things: `academic-calendar/events` is institution-wide dates
   (term starts, holidays), and `timetable/my` is the student's own weekly
   teaching schedule. Picking one decides what the card _is_, which is a
   design decision rather than a repair — so neither was taken.

3. **The card is headed "This week" but the old endpoint answered a
   fortnight.** `modules/learn/data/week.ts` still carries that note. Whatever
   feeds it, is the window a week or two?

4. **What happens to the four reachable-but-empty timetable pages?** Same
   question one level up: withdraw them behind a redirect (the
   `my-assessments` precedent returns `null` with a `routeMap` entry), or draw
   a view for them.

---

## 3 · The admission application form and the student dashboard look like two products

**For:** Claude Design

Reported from outside the team, verbatim:

> "This takes me to the student application admission flow and the controls on
> the page are more complete now. I noticed this UI is different from the
> student dashboard i tested out earlier."

This is a real difference, not a misreading. The admission application form
lives in `app/(admission)/`, which is its own route group with its own step
components, and the student surfaces live in `app/(learn)/` against the
designed `learn` modules. They were drawn at different times and the applicant
walks straight from one into the other, so the seam is on the path every new
student takes.

### What shipped in the meantime

Nothing visual. Two defects in that flow were repaired without touching its
look: submission now names the answer that is wrong and navigates to it, and
an applicant who had their exam result can now reach the step that collects
it — previously that applicant could not submit at all. Both are behaviour,
and neither narrows or widens the seam.

No restyling was attempted, because "make the admission form match the student
dashboard" is a design decision about which of the two is the target, and the
answer changes how much work it is.

### The questions

1. **Which surface is the reference?** If the `learn` surfaces are the target,
   the admission form is reskinned onto those primitives. If the admission
   form is, the seam moves rather than closes.

2. **Is this one ask or a sequence?** The form is eight steps plus a review,
   each with its own drawn controls. A full reskin is a bundle; a narrower
   pass (type, spacing, buttons and inputs only, leaving layout alone) may
   close most of the visible gap for much less.

3. **Does the applicant-facing shell change too?** The seam the reporter hit
   is partly the surrounding chrome, not just the controls inside the form.

4. **Is there a drawn target for the admission flow already?** If a canvas for
   it exists in `qhub_handoff/`, this is a lift rather than a new treatment —
   worth saying so, since nothing in the repo points at one.
