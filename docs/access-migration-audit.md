# MMM-248 — application data access
Single operator, no client self-provisioning. RLS is enabled on every application table. Public job/customer/property tables permit only authenticated SELECT with owner_id = auth.uid(); mutations go through the verified operator RPC. Private schema has no client USAGE, and every private table revokes all table grants from PUBLIC, anon, authenticated and service_role. Private tables intentionally have **no RLS policies**: RPCs enforce operator identity and owner scope, with fixed empty search_path, and are granted only to authenticated. This protects append/CAS semantics and prevents direct ledger, evidence and quota tampering.
| Table(s) | Migration enforcing access | Intended API |
|---|---|---|
| public.jobs, customers, properties | 20261217090000_jobs_backend | owned SELECT; apply_job_mutation |
| private.operator, mutation_receipts | 20261217090000_jobs_backend | verified identity (20261217091000), mutation receipts internal |
| private.roof_inference_reservations | 20261217100000_roof_inference_quota | reserve_roof_inference |
| private.shared_records | 20261217120000_shared_records | read/put_shared_record |
| private.capture_histories | 20261217130000_capture_histories | read/put_capture_history; G-NAF extension 20261218160000 |
| private.derived_histories | 20261218140000_derived_histories | read/put_derived_history |
| private.commercial_histories | 20261218150000_commercial_histories | read/put_commercial_history |
| private.invoice_template | 20261218170000_invoice_template_sync | read/put_invoice_template |
| private.image_evidence, image_evidence_chunks | 20261218180000_image_evidence_sync | manifest, verified chunk writes/reads |
| job cursor (column, sequence, trigger) | 20261218190000_job_change_cursor | owner-gated read_job_page, sequence/trigger internal |
The RLS event helper restriction is in 20261218100400_restrict_rls_event_trigger_execution. Database bootstrap is a test-only auth stand-in, not a real Supabase session.
Disposable PostgreSQL CI tests: explicit full table inventory, RLS, all direct grants, private direct access attempts under anon/authenticated/service_role, owner/non-owner RPCs, migration on populated data, rollback and reapply of the cursor migration. No hosted migration or account change is authorised here.
Known hosted limitation: leaked-password checking requires Supabase Pro; the active project is Free. Do not upgrade; record as an unresolved release security control.
