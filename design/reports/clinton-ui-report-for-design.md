# Design ask — the admission form and the student surfaces look like two products

Filed as ask 3 in `qhub.portal.sandbox/DESIGN_ASKS.md` (commit `1264c10`).
This brief is self-contained, so it needs none of that repo's context.

## The report

Reported from outside the team, verbatim:

> "This takes me to the student application admission flow and the controls on
> the page are more complete now. I noticed this UI is different from the
> student dashboard i tested out earlier."

## Why it is a real difference, not a misreading

Two route groups, drawn at different times:

- the admission application form lives in `app/(admission)/` — its own route
  group, with its own step components
- the student surfaces live in `app/(learn)/`, built against the designed
  `learn` modules

An applicant walks straight from one into the other, so the seam sits on the
path **every new student takes**. It is the first thing a new student sees and
the last thing before they become a student.

## What shipped in the meantime — behaviour only, no visual

Nothing was restyled. Two defects in that flow were repaired without touching
its look:

1. Submission now names the answer that is wrong, in the words the step itself
   draws, and navigates to it. It previously said "review all errors" and then
   listed raw column names (`first_sitting_type, first_sitting_year, …`) to
   somebody filling in a form about their exam results.
2. An applicant who had their exam result can now reach the step that collects
   it. Previously that applicant could not submit at all, blocked by fields
   they were never shown.

No restyling was attempted deliberately: "make the admission form match the
student dashboard" is a design decision about **which of the two is the
target**, and the answer changes how much work it is.

## The questions

1. **Which surface is the reference?** If the `learn` surfaces are the target,
   the admission form is reskinned onto those primitives. If the admission
   form is, the seam moves rather than closes.

2. **Is this one ask or a sequence?** The form is eight steps plus a review,
   each with its own drawn controls. A full reskin is a bundle; a narrower pass
   (type, spacing, buttons and inputs only, leaving layout alone) may close
   most of the visible gap for much less.

3. **Does the applicant-facing shell change too?** The seam the reporter hit is
   partly the surrounding chrome, not only the controls inside the form.

4. **Is there a drawn target for the admission flow already?** If a canvas for
   it exists in `qhub_handoff/`, this is a lift rather than a new treatment —
   worth saying so, since nothing in the repo points at one.

## What would unblock the work

An answer to (1) alone is enough to start. (2) decides whether this arrives as
one bundle or several, and (4) decides whether it is a lift or a new treatment.
