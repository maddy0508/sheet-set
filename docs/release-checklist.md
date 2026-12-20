# Release evidence and rollback (MMM-215, MMM-298–301)

**Hold release.** This is a runbook. No platform has release approval. Use only synthetic fixtures in automated checks. Never publish a customer snapshot, a passphrase, a JWT, or an unredacted network trace.

## Before qualification

The business owner approves formula decisions, benchmark rights, privacy disclosures and any expenditure. The release operator records the source SHA, lockfile digest, runtime versions, migration versions, platform version and build number, SHA-256 of each signed or hosted artefact, previous working build, release notes and support contact. Assign named owners for support, monitoring and rollback before distributing a build.

Proposed performance targets for review before physical qualification are cold local startup under 3 seconds, search response under 200 ms for 1,000 synthetic jobs and geometry edits under 100 ms for a 100-vertex plane. Record p50 and p95 over 20 repetitions per build and device. Record map, document and sync timing separately under a documented network profile. Record timeouts and failures. Agree provider-specific budgets before grading them. Do not perform live inference for this check.

The browser CI smoke test caps the gzipped JavaScript requested directly by the initial HTML (entry and module preloads) at 180 kB. The invoice PDF engine loads only when rendering, but the offline worker still pre-caches it so the first PDF can be created without reception. This budget is not the full offline installation size or a measured physical-device startup time. The commercial browser test archives its first invoice with networking disabled and checks the recovered PDF bytes after offline reload.

Use desktop Chromium, a physical Android phone plus an independent second device, and supported iPhone and tablet builds. Record exact hardware, OS, browser or native runtime, viewport, connectivity and build before each test. Emulated sizes only qualify browser layout.

## Common acceptance checks

- [ ] Run the repository CI on the exact SHA. Keep the verify and database job URLs, failures and synthetic screenshots. Reproduce failures with the matching Playwright config and spec.
- [ ] Use the same synthetic job as tests/commercial.spec.ts. Confirm G-NAF selection, manual geometry and revision history, original evidence digest, takeoff, quote, invoice 124635 cents, payment 20000 cents and balance 104635 cents. Verify search after restart, archive recovery, encrypted export and independent clean restore. Demonstrate supported release and model paths separately before sign-off.
- [ ] Exercise the isolated two-device trial, denial, loss of connectivity, process interruption, competing edits and lost acknowledgement. Compare both ledgers. Collect actual device evidence separately.
- [ ] Check keyboard order, screen reader labels, high contrast, text zoom, motion reduction and touch accuracy. Verify manual fallback without imagery or AI.
- [ ] Review access policies, signup settings, data retention and deletion, image and address provider disclosures, encrypted backups and operator access. Verify that logs contain no personal data. Record unresolved controls.
- [ ] Rehearse recovery and rollback on a disposable copy. Obtain explicit approval for the target and distribution method.

## Platform checks

| Target | Required evidence before distribution |
| --- | --- |
| Web | Isolated URL and exact bundle, Auth settings, TLS and origin policy, service worker update and cold offline lock, IndexedDB migration and previous-bundle compatibility. |
| iOS | Signed build on supported Apple hardware, bundle ID, provisioning and entitlements, permission explanations, Keychain and file protection, privacy manifest and App Store disclosures, internal upgrade and recovery test. |
| Android | Signed release bundle, app ID, version code, supported SDK range, keystore custody, runtime permission denial, encrypted storage and backup exclusions, Play Data safety disclosure, internal upgrade and recovery test. |

Native build targets and signing evidence are absent. Never assume a browser result covers them.

## Incident response

Stop distribution on access failures, unexplained balance changes, data loss or stale measurement release. Preserve the encrypted device export and record the build, platform, time and redacted symptom. Check pending writes before any downgrade. Pause sync if schema compatibility is uncertain. For web, restore the last approved compatible bundle and verify the service worker updates. For native stores halt rollout and issue a signed forward fix with a higher version. Never clear operator storage or reverse live migrations as a shortcut. Rehearse schema and data repair in isolation and obtain separate approval for production work. Re-run the affected journey, check balances and notify the operator before resuming.
