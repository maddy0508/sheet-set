# Signed-in two-device trial and migration gate

Historical baseline: draft PR #1, `179cfa01715df8ef928520ee7e401c5b6dd729b8` (CI #78). This is a synthetic-only trial; no active-backend writes, paid services, AI inference or native-device claims.

## Read-only active history comparison (18 December 2026)

Active Supabase project: `sheet-set` (`sxilbcwzcfjodulqcury`), PostgreSQL 17.12. The only other listed project was unrelated and inactive. At the time of that comparison, isolated staging had not been created. The connected branch preview is not isolated staging; do not sign into it for this rehearsal.

Compared the committed SQL against the recorded migration statements (trimmed text comparison); timestamp differences are real migration-history drift, not additional pending schema changes.

| Committed timestamp | Recorded active timestamp | Migration |
|---|---|---|
| 20261217090000 | 20261217092843 | jobs_backend |
| 20261217091000 | 20261217092847 | verify_operator |
| 20261217100000 | 20261217124644 | roof_inference_quota |
| 20261217110000 | 20261217145805 | read_job_snapshot |
| 20261217120000 | 20261217165042 | shared_records |
| 20261217130000 | 20261217165355 | capture_histories |
| 20261218140000 | 20261218052444 | derived_histories |
| 20261218150000 | 20261218071243 | commercial_histories |
| 20261218160000 | 20261218072724 | national_address_locator |
| 20261218170000 | 20261218073232 | invoice_template_sync |
| 20261218180000 | 20261218083056 | image_evidence_sync |
| 20261218100400 | 20261218100400 | restrict_rls_event_trigger_execution |
| 20261218190000 | **absent** | job_change_cursor |

First eleven statements match their corresponding files. The event-trigger privilege migration was recorded as a direct REVOKE; the checked-in version guards the same REVOKE with a function-exists check for vanilla PostgreSQL portability. Its recorded chronological position is also different. The hosted helper exists and both anon and authenticated EXECUTE privileges are false (read-only catalogue check). The active catalogue confirms the operator and jobs tables exist, exactly one operator is provisioned, and the job cursor column, sequence, trigger, unique index and read RPC are absent. A second read-only catalogue comparison against a freshly migrated disposable PostgreSQL 17.12 pre-cursor database matched all 13 application relations (RLS enabled/forced flags and whether each role has any SELECT/INSERT/UPDATE/DELETE grant), all 3 policies (roles, command, predicate and check), and all 17 application function definitions (MD5 of pg_get_functiondef and execute privileges for anon, authenticated and service_role). The platform-managed RLS helper was checked separately. This is targeted metadata verification, not a byte-for-byte hosted database or Auth environment comparison.

**One pending semantic migration:** `supabase/migrations/20261218190000_job_change_cursor.sql`. Do not blindly run `supabase db push`, replay the old timestamped migrations, or automatically repair migration history.

## Future approval gate — not executed on active project

1. Separately authorise the exact target project and a maintenance window. Prefer a clearly isolated, approved staging project and a synthetic operator first. Confirm project ref, region, PG version, expected operator provisioning, active migration history and all private-table policies/grants; confirm cursor column, index, sequence, trigger and RPC are absent. Review application traffic and lock duration/row count without inspecting customer records.
2. Ensure an authorised, restorable database snapshot/backup, original evidence and encrypted client workspace export exist; verify restoration in isolation. Preserve old migration history and reconcile the timestamp mapping with explicit review. Confirm deployment/configuration targets; never copy privileged keys into browser builds.
3. Pause all writers/sync and apply **only** the reviewed pending SQL in a transaction through an authorised migration mechanism, recording version and result. Backfill locks/rewrites the jobs table; the unique owner/cursor index and sequence/trigger must be created before the new connected app is used. Older builds do not consume the new cursor; newer builds cannot pull from an unmigrated target.
4. Verify populated job counts/relationships/notes/revisions, positive unique cursors, sequence high-water mark, trigger existence, authenticated-operator-only RPC access and anonymous/non-owner denial. Check equal-timestamp rows, page boundary behaviour and exact commercial replay, then test two browser sessions on the approved staging target before resuming writes. Record final migration history and CI SHA.
5. If the transaction fails, it rolls back; inspect error and rerun preflight. Before any client has consumed cursor values, with writers stopped and reviewed backup available, the disposable reversal in `tests/database/cursor-rollback.sql` demonstrates removal of the new objects without changing existing job content; review separately for hosted use. Once any client has consumed a cursor, **do not drop/reset/recreate the sequence or reset cursors independently**. Prefer a reviewed forward-fix preserving monotonic cursor high-water and held conflict records; if full recovery is required, coordinate database and client restoration and explicit resync as one recovery event. No production mutation is authorised by this document.

## Evidence boundaries

- `npm run test:trial`: independent Chromium contexts, a phone-width viewport (390 × 844) and desktop; test-only HTTP adapter simulates Auth session/token and PostgREST transport, but runs committed application RPC SQL as the authenticated operator against a freshly created loopback PostgreSQL database. It blocks other external requests and uses synthetic G-NAF results. This cannot prove hosted Auth, real network configuration, hosted RLS environment, mobile browser hardware or native applications.
- The trial confirmed both conflict versions remain in the local audit archive after resolution, the next pull uses the advanced cursor and returns no rows, and the two sessions converge. Exact invoice/payment mutation replay is followed by a simulated lost acknowledgement and browser retry; the server has one invoice and one payment. Original synthetic evidence SHA-256 matches after SQL sync and encrypted restore; restored job relationships, settings, commercial histories and conflict archive match the source.
- Rehearses the observed chronological order and applies the pending migration on a populated job; executes the disposable reversal and reapplication. The previous full database contract test covers direct role denial and RPC authorisation.
- The connected app intentionally does not persist the access token. Offline work and reopening a job **within a still-valid signed-in session** are supported. A cold reload or expired session offline must remain locked; reconnect and sign in to recover saved local records. No authentication bypass.
- No approved hosted staging URL or credentials used, no physical Android/second-device or native iOS/Android QA performed. Do not classify browser emulation as physical-device evidence.

## Staging preflight (MMM-248)

PR #1 subsequently recorded a hosted trial of a209f20 on the separate Free project sheet-set-staging (hrxvvuzssgyfvawtskjm). The historical statements above describe the earlier local rehearsal. Do not use the active branch preview for trial data.

Run `npm run check:staging` from the repository root (on Node 24 behind an environment proxy use `node --use-env-proxy scripts/check-staging.mjs`). This reads the staging HTML, its main JS bundle and the isolated project's public Auth settings. It rejects redirects, ambiguous project bindings and signup that is enabled or unconfirmed. It never signs in, creates accounts or changes settings. A pass covers only those checks. Compare the reported asset with the intended build before recording device results.

On 18 December 2026, the staging entry /assets/index-CcsCxltE.js referenced the expected project but Auth returned disable_signup=false. Review and disable public self-registration on **staging only** with the project owner, then repeat the check. Operator RPC authorization remains a separate control. Do not change the active project.

## Operator trial (after staging checks)

Open the same **isolated staging** link in Android Chrome and an independent second device/browser; use the one authorised synthetic operator. Never use real job/customer information.

1. Sign in and link each device. On A create a synthetic job, select a G-NAF result, manually enter a roof measurement, save takeoff, estimate and quote. Tap Sync jobs; on B sync and open the same job.
2. Turn off connectivity on B without closing the page, edit notes and save. On A edit notes differently and sync. Reconnect B and sync; review both versions in Dashboard → Sync conflicts. Sync again before resolving. Select the intended version and sync both; expect one converged job revision, no silent loss of the other version.
3. On A record a synthetic accepted quote and external invoice; sync twice. On B sync and record a partial payment, sync twice; on A sync/reopen. Expect one invoice, one payment and identical outstanding balances on both devices.
4. While signed in, go offline and reopen the job from the job list; saved records remain. Cold reload while offline should lock the workspace with a reconnect message. Reconnect and sign in; verify all saved records return.
5. Export an encrypted backup from Settings. Restore only in a clean separately linked browser workspace of the same operator/project and verify records, evidence and balances. Keep the passphrase private; do not overwrite an existing workspace.

Record browser/device versions, target ref, SHA and expected/actual results separately. Report discrepancies, not credentials or customer data.

### Connection status on a cached cold start

A browser can report online after reopening the cached app even while its
network requests fail. The production app checks its own origin with a
credential-free, uncached HEAD request before enabling connected sign-in.
The service worker handles only GET, so a cached shell cannot satisfy this
check. A server response establishes reachability to the app, not to Supabase;
the existing authentication and sync checks still apply. An offline event
cancels an outstanding probe, and reopening offline does not expose the
connected workspace. The local-only workspace can still open and save jobs.
