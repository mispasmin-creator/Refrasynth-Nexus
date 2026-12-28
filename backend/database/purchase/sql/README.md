# Mismatch workflow

## Debit Note editing

Apply `debit_note_details.sql` for existing databases. Debit Note Action → Update opens a
scrollable form with linked lift/PO/PR details, image URLs, transport fields, Debit Amount and
Remarks. Edits are stored on the debit note; original Mismatch Remark remains read-only.
Save uses the record's `updated_at` to reject stale forms. Run `scripts/testDebitNoteModal.tsx`
with `node --import tsx` for modal and validation checks.

For an existing database, run `mismatch_workflow.sql` before starting the updated server.
Fresh installations can use `supabase_purchase_schema.sql`, which includes the same upgrade.

- Quantities use explicit units. The receipt form records MT; no size-based KG guessing is used.
- Quantity difference is Receive minus Bill, rounded to 3 decimals.
- A quantity mismatch is created only for shortage exceeding 0.05 MT for Vendor or 0.10 MT for Transporter.
- Material Receipt has a Shortage Responsibility selector. Existing receipts default to Vendor.
- Lab Alumina below the PO minimum or Iron above the PO maximum creates a lab mismatch.
- Missing lab values are skipped; an explicitly measured zero is a real result.
- `open` and `under_review` are Active. Acknowledged, resolved, waived and sent-to-return rows are History.
- Review opens entry details. Resolve sends the lift to Accounts Audit and moves its mismatches to History.
- A subsequent recheck preserves the resolution; retrying Resolve does not rewind a processed Audit entry.
- To PR requires a remark and a positive quantity no greater than the received quantity.
- Return creation and mismatch status updates are atomic. Retries cannot create duplicate return requests.
- Incoming Mismatch returns are saved as `draft` in Purchase Return Pending. Create Return opens
  the same prefilled Add Return modal; finalizing updates that row to `pending_approval`, preserving
  its PR number, and moves it into Return Approval Pending. Purchase Return keeps it Pending
  with an Awaiting Approval label until a decision is recorded.
- The snapshot fetches tables in ordered batches of 200 to avoid the default API row cap.

Verification:

```text
node --import tsx scripts/testMismatchWorkflow.tsx
node --import tsx scripts/verifyMismatchSnapshot.ts
```

The live snapshot check is read-only. Run `test_mismatch_workflow.sql` for database regression checks;
its test fixtures and actions are rolled back in the same transaction.

## Add Return form

For existing databases, apply `purchase_return_details.sql` after `mismatch_workflow.sql`.
The Add Return modal selects a received lift, fills its PO/product/bill information, and records
product rate, return quantity/reason, transporter, vehicle and an optional credit-note image.
PR numbers are assigned on the server. Existing non-rejected requests count against the available
received quantity. The shared database guard also applies to returns sent from Mismatch.
Credit-note images are stored by permanent Storage path; view links are signed when loaded.

For an already upgraded database, apply `purchase_return_numbering.sql` to give manual and
Mismatch returns the same firm-specific PR-001, PR-002 sequence. Both insert transactions use
`next_purchase_return_number`, which locks the firm until commit to prevent concurrent duplicates.
Opening/cancelling a modal and retrying a completed request do not consume numbers.
Existing saved return numbers are preserved.

Apply `purchase_return_pending.sql` after the numbering upgrade. Manual Add Return submissions
are finalized immediately and await Approval. Incoming `draft` requests reserve their quantity;
editing their return form excludes their own reservation from the previous-return total.
Run `test_purchase_return_pending.sql` to verify finalizing the same PR, Approval routing,
saved details, quantity limits, retries and stale submissions; all test records roll back.

Apply `purchase_return_approval.sql` next. Approval Pending has Approve and Reject actions.
Either decision updates the original return and saves a decision record atomically. Both pages
show approved/rejected (and later dispatched/completed) returns in History. Rejected quantities
become available again. `test_purchase_return_approval.sql` verifies both routes and retries with rollback.

Run `node --import tsx scripts/testPurchaseReturnForm.tsx` for form checks and
`test_purchase_return_details.sql` for transactional database checks (all fixtures rolled back).

## Mismatch review routing

Apply `mismatch_review_routing.sql` after the upgrades above on an existing database.
The Review modal contains Resolve and PR actions. Select an action, enter a Mismatch Remark,
then use Submit Resolve or Submit PR. PR requires a remark; Resolve accepts a review note.
Resolve creates/reuses the account entry in
Pending Audit without inventing a Bilty document; the real Bilty attaches later to the same entry.
PR saves the return request using the existing remark and quantity validation.
Pending mismatches and PR-routed lifts are excluded from the Accounts queue, and stale Audit
actions are rejected by the API. `test_mismatch_review.sql` verifies both routes with rollback.

The original `resolution_remark` / `pr_remark` stays on the Mismatch record. The API joins those
notes by lift as `mismatchRemark` for Accounts (all stages), Purchase Return, Return Approval and
linked Debit Notes. Audit, return and debit reasons remain separate. Repeated notes from multiple
checks on the same lift are deduplicated. `scripts/testMismatchRemarks.tsx` covers this display flow.
