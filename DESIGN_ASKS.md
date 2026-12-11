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

---

## 4 · B203 §3 assumes the admission form is public; it is behind sign-in

**For:** Claude Design · follows the B203 ruling on ask 3

B203 is being lifted and passes 1 and 2 turn out to be reuse rather than a
canvas port — `Registration Form.dc.html` was already lifted (B87) and lives
at `src/modules/registration-form/public/`, with `StudentFormShell`,
`StudentForm`'s field treatments and `registration-form-tokens.css` (scoped
`.qhub-register`, with a guard test). That is better than the ruling assumed.
Two of its statements do not hold against the code, though, and both are about
the SHELL rather than the controls.

### What the ruling says

- §3: "There's no portal navigation, because an applicant isn't a student yet."
- §1: "Before sign-in, a public form takes the school's brand colour... After
  sign-in, the portal accent takes over."

### What is actually there

`app/(admission)/layout.tsx` wraps the whole route group in
`RoleGuard role={ADMISSION_AREA_ROLES}`, plus `InfoBar` and `NavBar`. An
applicant filling in the admission form **is signed in** and **does have
portal navigation** today.

The drawn registration form is a different surface. `/register` is public by
explicit argument — its own route group with no layout, because "it draws the
SCHOOL's header, it is read by people with no account, and a portal nav
offering them a dashboard would be an invitation to a door they cannot open".
That argument is what gives its shell no nav. It does not transfer to a
surface whose occupant has an account and is already inside.

So "before sign-in" never describes the admission form, and removing its nav
would take away the only sign-out and notifications an applicant has.

### What is shipping in the meantime

**Pass 1 only, and no shell change.** The field treatments and the token
family can be adopted inside the existing page without touching the layout,
the nav or the guard, so the controls stop looking foreign while these two
questions are open. Nothing about the chrome is being invented.

### The questions

1. **Does the admission form keep the portal chrome?** It is a signed-in
   surface. If it keeps `InfoBar`/`NavBar`, §3's shell is lifted only from the
   card down — brand band, stepper, one-card-per-step, saved line, footer —
   and the footer in particular may be wrong under a portal nav.

2. **Which accent, then?** By §1's own rule ("after sign-in, the portal accent
   takes over") a signed-in applicant gets the portal accent, and the brand
   band of §3 would be the one brand-coloured element on an otherwise
   portal-accented page. Is that the intent, or should this surface be brand-
   accented throughout because it is still a funnel?

3. **Or should the admission form become public?** That is the other way to
   make §1 and §3 true as written, and it is a product decision rather than a
   visual one — it would mean an applicant filling it in before they have an
   account. Worth saying explicitly if that is what was pictured, because it
   is a much larger change than a reskin.

---

## 5 · Two admission controls have no drawn treatment to lift

**For:** Claude Design · follows B203, raised during the pass-1 lift

Pass 1 shipped for three of the five field primitives — FormInput, FormSelect
and FormTextarea now carry `FieldRender.tsx`'s treatment value for value, with
a test comparing the two so the copy cannot drift. Two primitives could not be
lifted because the registration form does not draw them, and one state has no
drawn form at all.

### 1 · There is no drawn switch

`FormSwitch` is used on four steps (PersonalInfo, NextOfKin, Sponsor,
Qualification) and always with a `description`. Nothing in the registration
form draws a switch: there is no `role="switch"`, no toggle, and
`controlKind()` has no switch branch — its comment says a yes/no question is
drawn as **a radio pair**. The only `role="switch"` in the module is in the
admin builder, outside the designed token family.

Its row is also structurally unlike the other four: `rounded-lg border p-4`, a
bordered card rather than a bare stack, and it is the one primitive that
renders no error line. No control in the registration form is wrapped in a
bordered row.

**The question:** should these four become radio pairs, per the drawn
convention for a yes/no? If so the `description` needs a home — no drawn
boolean control has a description slot. Or should a switch be drawn?

### 2 · The drawn file field is not an upload

`FormFileUpload` is used on six steps. The drawn `file` control is a static
`<span>` reading "Choose file" — no `<input type="file">`, no change handler,
no click target. Absent specifically: the drop area, the upload icon, both
prompt sentences, the chosen-file preview, the file-size line, the remove
button and the multi-file list. `REMOVE_FILE = "Remove"` exists as a constant
that no drawn control consumes.

So the registration form's file field is a placeholder for a form builder's
preview, not a working upload. The admission form's upload actually works and
people have filed documents through it.

**The question:** this one needs drawing rather than lifting. The chip's
geometry can be ported for the trigger, but the drop area, the preview and the
remove affordance have no source. Is a full treatment coming, or should the
existing upload stay as-is until then?

### 3 · There is no drawn invalid state

No control in the registration form carries `aria-invalid`, an error border, an
error background or an error ring — verified across `FieldRender.tsx` and the
token sheet. Pass 1 therefore dropped the red border and now marks a bad
answer with the drawn error line alone. `aria-invalid` stays on the element,
because it is what a screen reader reads rather than a colour.

**The question:** is the line alone intended? It reads as deliberate in the
registration form, but that form also turns its lines on only after Continue
is pressed, whereas this one validates per field as you type.

### Also worth knowing: three siblings a FormFields restyle cannot reach

Not questions, but they will look wrong next to the lifted fields and are
listed so the next pass is not surprised:

- `ProgramSelectionStep.tsx:95-127` hand-rolls a picker duplicating
  FormSelect's envelope and bypassing it, directly above a real FormSelect.
- `ProgramSelectionStep.tsx:97, :138, :148, :149` write their own asterisks and
  their own `<label>` rather than using the primitives.
- `ReviewStep.tsx:388-406` hand-rolls a second Switch-and-Label pair inside a
  card, which a FormSwitch change could never reach.

---

## 10 · A school can be locked out of its own short name, and the locked state has no drawn way out

> **Why this is §10 and not §6.** Asks 6–9 were filed and then reverted out of
> this register — §6 was the yes/no radio pair (`4c960b2` reverted `91539f8`),
> §7 the upload's three sourceless states (`bf04526` reverted `aca026a`), and
> §§8–9 two things B204 describes that do not exist plus the account menu
> (`64a61fe`). Reusing 6 would collide with whatever notes still refer to those,
> so this one starts past them. 6–9 are burned, not available.

**For:** Design · raised by a production defect fixed on 2026-12-11

A school's short name is the `KASU` in `RS-KASU-202610`. Once a remittance
statement carries it, the API refuses to change it — B133 §4's lock, and the
Identity card draws it as a replacement of the field by the name and a chip.

The refusal used to compare the incoming name against the **stored** column,
which is `NULL` until someone confirms one. So the _first ever_ confirmation
read as a change and was refused — permanently, for any school that had already
issued a statement. The backend now compares against the segment the school's
existing references already carry, and stands the lock down entirely when that
segment is unreachable. **The card was not touched**, because the state it needs
to express is not drawn.

### Four states are reachable; one has no drawing

`locked` and the status marker are computed from _different_ server fields —
`statementCount > 0` at `ShortNameCard.tsx:161`, `data.confirmed` at `:203-209`
— so all four combinations exist:

|             | editable | locked            |
| ----------- | -------- | ----------------- |
| ✓ Confirmed | drawn    | drawn             |
| Suggested   | drawn    | **nothing drawn** |

The fourth is a real school: it never confirmed a name, statements went out
under the auto-derived one, and the card now shows `Suggested` beside a chip
saying the name is locked — two labels that contradict each other, and no way
to act on either. The API would accept the one name that resolves the state;
the card offers no means to send it.

### What it costs the school

Nothing cosmetic. `short_name_confirmed_at` gates the Qverse Student ID issuer
and the go-live checklist's Identity row, so the school cannot issue student
IDs and cannot finish go-live. What its students see, verbatim
(`qhub_backend_api/app/Modules/Campus/Support/CampusLock.php:148`):

> Your school hasn't finished setting up Campus. There's nothing you need to do; it opens here when it's ready.

Which is true of the student and, until this is drawn, true of the operator too.

### What shipped in the meantime

The backend only. The lock now reads the in-use segment, and
`lockCanBeSatisfied()` stands it down when that segment is not a valid short
name or is already held by another school — the two cases where the refusal
admitted no value at all. Deployed, with the guard pinned in both directions by
mutation. **No UI was invented**: the card renders exactly as before, so the
rescue is reachable by API and not by operator.

### Six claims this ask rests on, each verified against the files

| claim                                                                                                            | verdict                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The locked row has **no** drawn action — the canvas's `Confirm` sits inside `snEdit`, i.e. unlocked-only         | **CONFIRMED** — `Marketing Intelligence.dc.html:2811` opens `snEdit`, `:2813` nests `snSugg` inside it, and `:8083` defines `snEdit: !(lockN > 0)`. The locked row at `:2810` holds a name span and the chip, nothing else               |
| A one-press confirm of the suggestion **was** drawn for the unlocked state, and was not lifted                   | **CONFIRMED** — drawn at `:2813` with `snConfirm: () => set({ conf: derived, draft: null })`; the shipped card gates its only button on `dirty` (`ShortNameCard.tsx:279`), so the operator must retype the value the field already shows |
| The console already has a voice for this field, which the card does not use                                      | **CONFIRMED** — `wizardAdmin.ts:532,535,538,543` export `"Suggested — check with the school"`, `"✓ Confirmed"`, `Use ${short}` and the help line; the card imports **none** of them (0 hits) and hand-writes its own                     |
| The canvas draws an inline refusal slot under the field; the lift routed refusals to a toast instead             | **CONFIRMED** — `snErr` drawn at `:2818`, its three sentences composed at `:8081`; the card renders refusals through `sonner` (`ShortNameCard.tsx:137`)                                                                                  |
| A shared typed-confirmation primitive exists, already used in this same drawer                                   | **CONFIRMED** — `platform-shared/ConfirmProvider.tsx:83` (`ready?: (value: string) => boolean`), `:97` `affirmativeReady`; used at `InfrastructureTab.tsx:307` and `InstitutionDrawer.tsx:1358`                                          |
| The ruled companion line `"Registration references keep {old}: …"` is **already deferred**, not an open question | **CONFIRMED** — ruled at `b207/RULINGS_B207_B206_RECON_ANSWERS.md:134`, deferred at `DEFERRED_BACKLOG.md:6459`; ships nowhere (0 hits on two spellings, control returns 6). **Not re-raised here**                                       |

One earlier reading of this gap claimed the locked-state action was already
drawn and merely dropped in the lift. That was wrong, and it is corrected above
— the first question below is genuinely new work, not a re-lift.

### The questions

**1 · Does the locked chip gain a way out, and what does it say?**
The API now admits exactly one value: the segment the existing references
already carry. So the affordance has no free text — it is a single named action
on a single value. Nothing like it is drawn. The honest framing for the
operator is that it changes nothing about the documents already sent and
unblocks everything downstream, which is a strange sentence to put on a chip
that currently says the opposite.

**2 · ~~Should the dropped one-press confirm come back?~~ SHIPPED 2026-12-11,
no treatment needed — it was a re-lift of `:2813`.**
An operator who agreed with the suggestion had to delete a character and retype
it to the same string before the button would fire; the canvas drew `Suggested`

- `Confirm` as a pair and the lift collapsed both into one `dirty`-gated
  `Save`. The gate now arms on the drawn `snSugg` state as well, sending the
  value the row is **displaying** — not `derived`, because a school can hold an
  unconfirmed stored name and confirming `derived` would change what the operator
  is looking at. **No visual changed**: the button keeps its shipped solid
  treatment and the pills keep the placement this card chose, so question 3 below
  is untouched. Predicate extracted to `short-name-row-state.ts` with 11 cases;
  four mutants killed, including one that confirms `derived` and one that arms a
  cleared field.

**3 · Which voice wins?** Two console surfaces set this same field and speak
differently — the wizard says `"Suggested — check with the school"` and
`Use KASU`; the card says `Suggested` and `Confirm`. Should the card adopt the
wizard's constants, or are the two registers deliberate because the wizard is
provisioning and the card is administration?

**4 · Does the card reclaim the drawn refusal slot?** You drew an inline line
under the field with three sentences, including the taken case. The lift kept a
reworded shape sentence inline and sent taken and locked to a toast, so two
refusals of the same field appear in two different places. The drawn slot is
still there to lift.

**5 · The chip does not pluralise** — at a count of one it reads
`🔒 Locked — 1 statements use it`. Flagged in the code at
`ShortNameCard.tsx:239-247` and still unanswered; it is now visible to any
school in the state this ask is about, since one statement is enough to lock.

**6 · Does the rescue need a confirmation step?** It has one real consequence:
the school's future references diverge from the ones already sent
(`RS-Y-202610` behind, `RS-YABATECH-202611` ahead). That is unavoidable for
these schools and is why the guard shipped, but it is the kind of
future-differs-from-past fact the console states elsewhere before an operator
commits. If it warrants the typed-confirmation ladder, the primitive is already
in this drawer (claim 5 above).

### What the API would add, so the cost is visible

The card cannot currently tell "locked, nothing to be done" from "locked, but
the in-use segment is still confirmable" — nothing served distinguishes them.
Two fields on the existing read close it: `lockApplies` (bool) and `inUse`
(string), both computed from code that already exists. The cost is one extra
central-database query on every card read, which today does none. Worth knowing
before the treatment assumes the state is free to detect.
