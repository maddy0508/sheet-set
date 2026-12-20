# Commercial trial evidence · draft PR 1

Baseline fd7632b · [PR checks](https://github.com/maddy0508/sheet-set/pull/1/checks) · synthetic records only. Rows below are ready to paste into Linear. No hosted operator or physical Android result is claimed.

| Ticket | Evidence and outstanding work |
| --- | --- |
| MMM-285 | 344c12b and cd36c61 · tests-trial/two-session.spec.ts saves a draft then records a separate numbered external quote dated 2026-12-17. Both revisions and the accepted ID/reference survive ledger corrections, closure, reopening, restore and subsequent price changes. No sending or actual issue. |
| MMM-286 | cac1b8b · tests/commercial.spec.ts verifies the missing-artwork gate and an explicitly unbranded $1,246.35 internal draft. The approved 31,174-byte WebP was absent from the two attachments and checkout. Visual comparison, legal field approval and branded issuance remain open. |
| MMM-287 | 344c12b, cd36c61 · Independent PostgreSQL connections race case variants of each external quote and invoice number. Exactly one applied and one conflicted per pair. Numbers are operator supplied. The app does not allocate a new external series. A4 PDF archives are immutable internal copies. |
| MMM-250 | 344c12b · Device PDF records bind job, type, quote, immutable source digest, artwork reference and bytes. Hash and source mismatch tests reject substitution. Encrypted restore reproduces exact file hashes. Local PDF archives are outside commercial sync. See commercial-workflow.md for limits. |
| MMM-289 | 9d2dc68, cd36c61 · Real local PostgreSQL with simulated HTTP/auth. Lost acknowledgements and repeated requests for invoice, receipt and reversal. Signed entries in cents were 20,000, −20,000, 20,000 and 104,635, giving 124,635 net and zero outstanding. Repeated reversal rejected. Unit coverage includes overdue after reversal, overpayment, missing reason and cross-invoice IDs. |
| MMM-290 | 741dbf5 · Two synthetic costs of $700 and $200 against $1,246.35 no-GST invoice revenue produced $346.35 gross profit and 27.79% margin. No costs means incomplete. Cost revisions preserve old sources. |
| MMM-291 | 741dbf5 · Trial reports missing costs and unpaid balance before close. Verified paid close against the signed geometry, archived quote and invoice, and site check. Session B received closure without inheriting A's release. A reopened with a warranty reason. Both events survived sync and restore. |
| MMM-252 | 02994b5 · Restored workspace at 390 px searched offline by customer, address, job ID, quote number and invoice number. Exact field match wins over incidental token. Document links open the matched record. Archive filtering covered in job-lifecycle-navigation.spec.ts. |
| MMM-254 | e731f5d · Timeline links receipt and external invoice events to invoice review, acceptance to the original quote revision, and cost and closeout events to review. tests/commercial.spec.ts verifies focus after encrypted restore. |
| MMM-295 | 02994b5 · Both session backups restore into empty owner-linked profiles. Commercial records and local release differences preserved. A’s PDF hashes matched after changed business name, sheet rate and injected invalid replacement artwork on the isolated restored profile. This does not verify a branded original. |
| MMM-299 | 02994b5 · Signed-in Chromium 390 × 844 checks horizontal fit, narrow search and archive retrieval. No physical-device performance qualification. |
| MMM-300 | 02994b5 · Desktop and phone-width Chromium cover the commercial workflow and offline access. Native parity remains unverified. |
| MMM-294 | 741dbf5 · Two-session PostgreSQL 17.12 trial passed using synthetic HTTP and auth. Hosted preflight found the expected Supabase URL but public signup enabled. Management credentials and synthetic operator login unavailable. No staging write or deployment. |
| MMM-298 | Physical Android pending. Maddy’s procedure is in android-staging-check.md. |
| MMM-261 | f6d514b · Synthetic adjacent-building test selects the unique anchor-containing candidate even when the neighbour has higher confidence. A wrong anchor is scored separately. |
| MMM-262 | f6d514b · Pixel overlap is measured only for correct buildings. Two synthetic outline cases averaged 0.75 IoU. No real image or inference was used. |
| MMM-265 | f6d514b · Overlap, occlusion, clipping and no target all abstain in the scripted fixture. A deliberately unsafe prediction is counted. Confidence calibration still requires authorised benchmarks. |
| MMM-267 | f6d514b · Seven synthetic sites give 2/3 correct selections, 4/4 required abstentions and two intentional per-case regressions. These test the evaluator, not a trained model. No provider call, upload, pitch inference or training. |

**Next ticket MMM-294.** Verify staging management access for the existing project, disable public signup only there, run preflight and verify schema and tested SHA before hosted replay. MMM-286 needs the original artwork in parallel. Manufacturing remains gated.

## Field follow-up · MMM-287 / MMM-290

- Cost panel keyed to job identity, not ledger revision; clears a cost/revision form only once the write reports success. Browser and isolated trial regressions add $700 sheets, $200 labour, revise sheets to $725 and add $45 delivery. Expected $970 costs, $276.35 gross profit, 22.17% margin on $1,246.35 revenue. The original $700 remains in history; invoice and receipt amounts are unchanged.
- New archived PDF generation wraps words before splitting an overlong token. Archived bytes are never regenerated. The browser regression instruments A4 canvas placement, checks all pages are 595 × 842 pt, verifies full scope content and an overlong token, retrieves the exact bytes after offline reload, encrypted restore and changed business settings. The optional local `SHEET_SET_VERIFIED_ARTWORK` path runs the same regression with the original artwork; the exact 31,174-byte/hash gate remains unchanged, and the file is not committed. CI uses the intentionally plain synthetic record.
- These are internal copies; no issuance, external sending, staging or physical-device claim.

### Refreshing a closeout pack on the same device

When another tab saves a receipt, use **Refresh closeout pack** to reread the current saved receipt and balance without reloading open forms. Choosing a saved closeout still uses the receipt count, costs and document fingerprints recorded at that close. The refresh does not record a payment, change a checklist or issue a document.
