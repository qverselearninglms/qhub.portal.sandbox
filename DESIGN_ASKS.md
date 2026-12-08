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
