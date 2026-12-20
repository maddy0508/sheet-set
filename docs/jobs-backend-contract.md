# Jobs backend contract v1

Scope: one provisioned operator, one business, existing Jobs create/update only. No live backend is configured by this change.

## Ownership and API

- Privileged migration administrator provisions the single operator by inserting their existing Supabase Auth user UUID into `sheet_set_private.operator`. Do not insert a sample ID or expose provisioning to clients.
- Authenticated read access: `customers`, `properties`, `jobs` via RLS (owner from verified auth.uid()). Anonymous access denied. Client table writes are revoked.
- Write RPC: `apply_job_mutation(p_mutation jsonb)`. Payload is the existing CreateJobMutation or UpdateJobMutation v1. Client cannot choose the owner. Linked record identities are scoped and immutable; current clients create distinct linked records per job.
- Response: `{"status":"applied","revision":0}` (or the new revision) or `{"status":"conflict","revision":number|null}`. Null means job missing. Conflicts do not modify records or create an applied receipt.
- Retry the identical payload and ID after uncertain transport outcomes. Applied receipts are transactional with the records and return the original response. A changed payload with an already-applied ID is rejected. Stale revisions are conflicts, never automatic overwrites.
- Activity is created by the server; canonical activity and timestamps will be retrieved during reconciliation. Client activity history is not accepted as authoritative.
- SQLSTATE 42501 = no authorised operator; 22023 = invalid mutation / mismatched identity; malformed input may also return PostgreSQL data errors. Do not retry permanent validation/authorization errors automatically.
- Client must retain original queued payloads until acknowledged, preserve ordering per job, retain conflicts for review and never discard unsent records on sign-out. Local data ownership, auth UI and server replay are separate implementation tasks.

## Testing and rollout

CI runs the migration against a disposable PostgreSQL 17 database with test-only roles and a simulated auth.uid() claim. This tests actual SQL and permissions, not real Supabase JWT authentication/PostgREST. No live project is touched. Before connecting real business data, run against a local/staging Supabase instance, verify real JWT/anonymous/other-account requests and inspect grants. Provision the operator only after confirming account identity. Disable public registration in production. Keep service-role credentials server-side.

Migration is transactional and additive. Rehearse on an empty/staging DB; if migration fails it rolls back. For recovery after data exists, take verified backup/export and restore to a separate instance or use a corrective forward migration. Do not drop tables or mutation receipts with live data. Existing browser IndexedDB is not modified by the migration. Actual server connection, ownership adoption of existing local records, backup/restore, settings, financial/roof records and native clients remain separate.

References: https://supabase.com/docs/guides/database/postgres/row-level-security ; https://supabase.com/docs/guides/api/securing-your-api ; https://supabase.com/docs/guides/database/testing
