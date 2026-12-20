# Sheet Set commercial workflow

## Operating boundaries

Use synthetic records for trial work. The app records external issues and existing receipts. It does not deliver a document, issue a tax invoice, process a payment or approve a manufacturing order. Before connected use the isolated database needs the new commercial history migration. No hosted migration has been applied by this pass.

### Documents

1. Save the estimate, enter the reviewed scope and confirm review. Leave the external issue date blank for a draft. Edits save a new immutable snapshot, retaining the earlier estimate, business details and customer. To record a quote already issued elsewhere, supply its unique number and actual issue date. Confirm only the exact external record. Acceptance is tied to the latest quote ID. Changes after acceptance require a separate variation workflow, which remains outside this version.
2. Create the invoice draft from the accepted snapshot. Use the installed, verified original artwork for the branded preview or explicitly select a plain draft. The artwork must match the 31,174-byte WebP and digest in commercial-document.ts. Original-artwork visual fit still needs verification. A plain copy is never evidence of a branded match.
3. Record the external invoice number and optional due date. Numbers come from the operator's existing numbering system. There is no invented automatic sequence. IndexedDB serialises writes on one device. PostgreSQL serialises competing histories for the operator, checks case-insensitive quote and invoice numbers and has a unique invoice index. Offline devices can enter conflicting references. Sync holds the conflicting history for review. Verify successful sync before relying on a number across devices.
4. Archive each document explicitly. The app creates an internal A4 PDF from the frozen snapshot. Text is rendered into page images, so the archive is independent of later fonts and settings. Text selection and accessible tagged PDF output remain limitations. An invoice archive without the installed original is a labelled plain record copy. The copy cannot subsequently be overwritten. Install verified artwork before archiving if it must appear. The archive is local and included in encrypted backup. It does not automatically transfer with commercial sync. Only the signed-in workspace should export private copies. Verify every restore into an empty workspace. Retain the encrypted backup and passphrase separately. Local data persists until removed with the workspace. Each PDF is limited to 12 million Base64 characters and the overall encrypted export has a 128 MiB limit.
5. On Dashboard or Jobs, enter the customer name, address, job ID, quote number or invoice number. The match reason is shown. Document buttons open a matching revision. Archived jobs are hidden on Dashboard. Use Include archived jobs on Jobs. A signed-in session can search offline. A connected workspace locks after offline reload until the same operator authenticates.

### Payments, margin and completion

Record receipts as positive integer cents. Give each a distinct bank reference. Check invoice allocation before posting. For a mistake, supply a reason, reverse the original in full and post a replacement with a fresh reference. Reversals use the exact negative original amount. No posted event is deleted. The balance is invoice total less net receipts. Overdue means a positive outstanding amount after the supplied due date in Melbourne. A missing due date stays unset.

Enter itemised costs with a source such as a receipt or timesheet. The latest revision of each item counts. Gross profit is recorded invoice subtotal excluding GST less costs excluding GST. Margin is gross profit divided by that subtotal. An absent cost list is incomplete. Explicit zero costs are allowed. The operator is responsible for confirming all expenses.

Use Job costing and closeout. Check the paid balance, current signed measurement matching the invoiced takeoff, both local PDF archives and entered costs. Record the job-specific completed site checks. Closing appends a review and queues a completed job status in the same device transaction. Reopen with a reason before correcting a closed ledger. The server synchronises the job mutation and commercial history in separate requests. Check both histories after an interrupted sync. Review history carries evidence identifiers, never a transferable local manufacturing approval.

## Recovery and evidence

See [per-issue test evidence](commercial-trial-evidence.md) and [Android staging steps](android-staging-check.md).

### Optional manual estimate lines

Labour (up to two decimal places of an hour, with an explicit hourly rate), overhead, surcharge and discount can be entered on a draft estimate. None is assumed or copied from a real job; missing optional lines stay unset, and an added line needs an explicit price. Surcharges and discounts are fixed amounts; discounts reduce the subtotal before tax and cannot make it negative. Labour is priced from integer hundredths of an hour and rounded once per line to the nearest cent. This affects new estimate revisions only. Existing quote, invoice and PDF snapshots are preserved.

### Closeout evidence after reopening

The closeout checklist separates current invoice balance and recorded costs from the local checks for a matching measurement release and saved quote and invoice PDFs. Refresh checks before closeout; actual closeout rechecks against the current records. The close event retains the completed site-check note, release reference, document fingerprints and payment count. Its saved checklist uses the ledger and cost history at that event, so changes after reopening do not rewrite what was checked then.

### Closeout pack (device records)

Open **Job costing and closeout → Job closeout pack**. The current view reads the saved measurement, draft materials, quote, invoice and receipts from this device; a saved closeout view uses the original receipt prefix, check notes, release reference and PDF fingerprints. When a quote is present, the pack resolves its exact measurement and takeoff IDs, not a newer substitute. Missing pieces are shown separately. Verified PDFs can be downloaded byte-for-byte without generating, issuing or sending a document. The pack can be opened offline inside an available workspace; it does not bypass the existing workspace lock or sync absent records.
