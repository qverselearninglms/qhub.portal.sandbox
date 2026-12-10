# B203 — pass 1 shipped, and the three things it could not answer

Pass 1 is built, tested and live in production. This is what went in, the two
places where the ruling's source does not exist, and the step you asked to see
for pass 3.

---

## 1 · One correction to the ruling's premise

§4 points at the public registration form for the field treatments. They are
not where the ruling implies: `StudentForm.tsx` draws only the per-field error
line. Every control — input, select, textarea, label, help line, checkbox,
radio, file chip — is in `registration-form/components/FieldRender.tsx`, as a
frozen `CONTROL` object spread into the input, the select and the textarea.

That is now the lift source, and it is why the three-across grid rows line up
with no per-step tuning: all three controls spread the same object.

## 2 · What shipped

`FormInput`, `FormSelect` and `FormTextarea` carry `FieldRender`'s treatment
value for value. A test compares my copy against the drawn object directly
rather than asserting the numbers twice, so if the registration form's
treatment changes, the admission form fails its build instead of quietly
drifting apart again — which is how the two surfaces came apart in the first
place.

Three consequences worth knowing:

- **The selects are now native.** That is what is drawn: a bare `<select>`
  with the user agent's own arrow, no `appearance: none`, no chevron, no
  popover. It also fixed something that could not have been fixed any other
  way — shadcn's `SelectItem` mounts inside a portal at `document.body`, so
  its menu was outside any token scope and would have stayed foreign no
  matter what was done to the trigger.
- **The textareas are a fixed three rows.** shadcn grew each box with its own
  content, so the two side by side on the personal-info step were level only
  while both were empty.
- **The red invalid border is gone**, because no control in the registration
  form draws one. A bad answer is marked by the drawn error line alone.
  `aria-invalid` stays on the element — it is what a screen reader reads, not
  a colour.

### One thing I did not take, and would ask you to leave untaken

I did **not** apply `.qhub-register`. Two of its eighteen token names collide
with shadcn tokens that Tailwind v4 compiles into utilities, and the scope
would shadow them for everything nested inside it:

- `--card` — `bg-card` would resolve to a literal `#ffffff` while
  `--card-foreground` kept its themed value and desynchronised. Live consumers
  are inside this subtree: the form's own page renders a `Card`, and the
  success modal is a plain fixed div rather than a portal.
- `--accent` — shadcn's is the near-white hover token paired with a near-black
  foreground; the register sheet sets it to `#1d5fbf`, so every `bg-accent`
  and `hover:bg-accent` beneath it would paint near-black on saturated blue.
  `learn-tokens.css` already documents this exact collision from the other
  side, with measured ratios, and concludes the estate must not read
  `--accent` across scopes.

Neither is needed: the drawn control writes its background as the literal
`#fff`, and `--accent` is read only by that sheet's focus ring. So the
admission form has its own six-token file, scoped per field rather than per
page, and a test that fails if either colliding name ever appears in it.

**The focus ring is the open question.** The register sheet's ring is a 2px
`var(--accent)` outline at 2px offset, product-wide per bundle 65 #8. Adopting
it would repaint every ring in this subtree `#1d5fbf`, replacing rings that
track `--ring`, which `branding-style.tsx` ties to the school's brand primary.
Since §1 says a signed-in surface takes the portal accent, adopting the
register ring wholesale would contradict the ruling rather than follow it — so
the existing ring is untouched pending the answer below.

---

## 3 · Ask 4 — §3 assumes this form is public, and it is not

§2's wording cannot be followed as written. The admission form sits behind
`RoleGuard`, inside a layout that renders the portal's `InfoBar` and `NavBar`.
There is no unauthenticated route to it. The genuinely public registration
form is a separate, already-lifted surface.

So, three questions:

1. Does the signed-in form keep the portal chrome, or does the applicant get a
   stripped shell like the public one?
2. Which accent does it take — the school's brand primary, as the rest of the
   portal does, or the register sheet's `#1d5fbf`? This also decides the focus
   ring above.
3. Or is the intent that this surface become genuinely public, in which case
   the ask is a routing and guard change, not a visual one?

Pass 2 is the shell, so it is blocked on question 1.

---

## 4 · Ask 5 — two controls have no drawn treatment

### The switches: four yes/no questions, and no drawn switch

Nothing in the registration form draws a switch. No `role="switch"`, no
toggle, and `controlKind()` has no switch branch — its comment says a yes/no
is drawn as **a radio pair**. The only `role="switch"` in the module is in the
admin builder, outside the designed token family.

What makes this look answerable rather than open: all four call sites are
already phrased as yes/no questions.

| field                            | label                         | description                                                |
| -------------------------------- | ----------------------------- | ---------------------------------------------------------- |
| `has_disability`                 | Do you have a disability?     | Let us know if you require any special accommodation       |
| `is_next_of_kin_primary_contact` | Primary contact?              | Mark this person as your primary emergency contact         |
| `has_sponsor`                    | Do you have a sponsor?        | A sponsor is someone who will be responsible for your fees |
| `awaiting_result`                | Are you awaiting your result? | Toggle this if you haven't received your exam results yet  |

So the drawn convention seems to fit all four. Two things do not carry over if
we take it: the row is currently a bordered card (`rounded-lg border p-4`),
and no control in the registration form is wrapped in a bordered row; and no
drawn boolean control has a **description** slot, which every one of the four
passes. The last description also says "Toggle this", which would need
rewording if it stops being a toggle.

**Confirm the radio pair and I will convert all four**, but the description
needs a home first.

### The uploads: the drawn file field is not an upload

The drawn `file` control is a static `<span>` reading "Choose file" — no
`<input type="file">`, no change handler, no click target. Absent: the drop
area, the icon, both prompt sentences, the chosen-file preview, the file-size
line, the remove button, the multi-file list. `REMOVE_FILE = "Remove"` exists
as a constant that no drawn control consumes.

It is a form builder's preview, not a working upload. The admission form's six
uploads do work, and applicants have filed documents through them:

`passport` (jpeg/png/webp), `first_school_leaving`, `o_level`,
`other_documents` (multiple), `first_sitting_result`, `second_sitting_result`.

This one needs drawing rather than lifting. The chip's geometry ports fine as
the trigger; the drop area, the preview and the remove affordance have no
source. **Is a treatment coming, or should these keep their current look?**

One small bug to fold into whatever you draw: the two uploads on the documents
step hardcode the hint "Max 5MB • Images, PDF, DOC" even where `accept` is
narrowed to images only, so the passport upload currently advertises file
types it rejects.

### Is the error line alone intended?

No control in the registration form carries an invalid state of any kind. That
reads as deliberate — but that form also turns its error lines on only after
Continue is pressed, whereas this one validates per field as you type. Same
treatment, different schedule. Worth a sentence either way.

---

## 5 · Pass 3 — the exam sittings step you asked to see

You said to send this step's current fields when I got here. It is smaller
than the ruling implies — six fields, no subject-and-grade grid:

**Row 1, first sitting** — a three-across grid:

- `first_sitting_type` — select, "Exam Type", options WAEC / NECO / NABTEB / GCE
- `first_sitting_year` — select, "Year", **37 options** (1990 to the current year)
- `first_sitting_exam_number` — input, "Exam Number", placeholder "e.g., 1234567890"

**Row 2, second sitting** — the identical three, `second_sitting_*`, shown only
when the applicant chose _combined_ results, revealed by a `height: 0 → auto`
animation.

**Plus two states of the step itself:**

- _Awaiting results_: the whole step is replaced by a blue info panel saying
  the step can be skipped and the details supplied later. No fields at all.
- _Combined results_: the heading gains a sentence saying both sittings are
  required.

Two notes for the drawing. The year select is now a native one with 37
options, which is a long native list on a phone. And the second-sitting block
sits inside a height animation, so any spacing you put on the outside of that
block will clip during the transition — internal spacing only, as the drawn
fields already do.

---

## 6 · Three hand-rolled siblings, so the next pass is not surprised

These bypass the shared primitives, so nothing done to `FormFields` reaches
them, and they now sit next to lifted fields looking stale:

- The program-selection step hand-rolls a picker that duplicates `FormSelect`'s
  envelope and bypasses it — directly above a real `FormSelect`.
- The same step writes its own required asterisks and its own `<label>` rather
  than using the primitives.
- The review step hand-rolls a second switch-and-label pair inside a card, which
  a `FormSwitch` change could never reach.

I can fold all three into the primitives once the switch question is settled;
they are mechanical, not design decisions.

---

## What I need, in priority order

1. **Ask 4 q1** (portal chrome or stripped shell) — unblocks pass 2.
2. **Ask 4 q2** (which accent) — unblocks the focus ring.
3. **Ask 5 switches** — confirm radio pair, and say where the description goes.
4. **Ask 5 uploads** — drawn treatment, or leave as-is.
5. **Pass 3** — the exam step above, whenever you get to it.

Everything not blocked on these is shipped and in production.
