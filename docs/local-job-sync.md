# Local Jobs replay contract

The shared replay runner preserves original payloads and sends each job's create/update sequence in revision order. Applied entries remain in IndexedDB as a durable history; conflicts and permanent validation errors block dependent updates for that job. Unknown responses, network failures and authentication errors stop the pass without acknowledging the operation. Replays do not delete job data. Concurrent browser replay is serialized with Web Locks; if unsupported, no sync is attempted.

The connected build has an explicit operator sign-in and device-link gate. Access expires or locks on cold offline reload; the same verified backend and operator are required to reopen records. The browser talks only to its configured HTTPS backend with the publishable key and the current operator session. Do not expose service-role keys. Device-only builds are separate and cannot open a linked workspace.

Sync is operator-initiated. The app pulls job pages with a durable cursor, retains held versions for conflict review, and synchronizes supported settings, imagery evidence, capture/derived histories and commercial records after replay. PDFs and local measurement sign-offs have separate device/backup evidence; synced jobs do not inherit another device's sign-off. See [connected build](connected-build.md) and [two-session trial](two-device-trial.md).

The synthetic PostgreSQL trial drops the connection **after the first queued job update commits but before its acknowledgement**. It verifies the second update is still pending, both mutations finish after backoff and retry, server revisions advance exactly twice, and the paid invoice and receipts are unchanged. Earlier trial steps also exercise independent receipt acknowledgement loss and preserve exact archived PDFs. This is not current hosted or physical-device qualification. Keep applied receipts until a verified compaction protocol exists.

On the connected Dashboard, the Sync queue lists saved job-detail changes by job. A held server version can be opened directly for review; queued changes for other jobs stay visible. Retry respects recorded backoff and does not force rejected changes or merge conflicts. Archived versions remain available in the conflict history. Device-only jobs do not promise server sync.

References: https://supabase.com/docs/guides/api/creating-routes ; https://supabase.com/docs/guides/getting-started/api-keys
