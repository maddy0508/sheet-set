# Measurement to quote · draft PR #1

[Branch checks](https://github.com/maddy0508/sheet-set/pull/1/checks) · baseline 8d2e757 · synthetic fixtures. Each row below is a separate Linear update. Local release records and their takeoff links stay on the device and in encrypted backups. Synced drafts still carry their source measurement, takeoff and rate revisions. A device without the release displays an unlinked draft.

| Issue | Evidence and limits |
| --- | --- |
| MMM-269 | 7002605 · measurement-release.test.ts rejects self-intersection, missing elevation and mismatched totals. release-flow.spec.ts blocks plane 1 with missing pitch before correction. |
| MMM-277 | 7002605 · 3 mm field uncertainty fails a 2 mm job tolerance and passes 4 mm. Field evidence, inputs, 3D model and rule version are preserved. This is an operator-entered bound. |
| MMM-270 | 7002605, f1c7d95 · Manual operator review, optional job check and append-only releases. AI and image proposals stay drafts. Local sign-off only. Manufacturer approval and hosted release transfer remain open. |
| MMM-281 | 2cdfcc4 · roof-takeoff.test.ts verifies two pitched planes, 28 blanks of 7,122 mm, 199,416 mm total. Convex pitched layouts only. Final cut dimensions remain unavailable. |
| MMM-282 | 2cdfcc4 · 10,000 mm classified ridge with explicit 5% allowance gives 10,500 mm draft capping. Unknown edges are excluded. Flashings and installation items need field and supplier confirmation. |
| MMM-283 | 2cdfcc4, f1c7d95 · Material summary recomputes geometry and stock using convex-strip-v1. Altered pitch or a 1 mm stock discrepancy fails export. Local release link recorded atomically. |
| MMM-278 | 811210d · release-flow.spec.ts reproduced enabled Save quote draft on 8d2e757. Tab B changes the same profile while A reviews. A flags the stale revision, disables save and retains scope. The transaction still checks freshness. |
| MMM-284 | 811210d, 96644f6, f1c7d95 · 14 × 7,122 mm = 99,708 mm. At $12.50/m and $13.50/m the no-GST snapshots are 124,635 and 134,606 cents. A 30° revision gives 81,536 mm and 110,074 cents. Unset rates remain distinct from zero. |
| MMM-285 | 96644f6 · Two saved draft quotes, synthetic acceptance of revision 2, offline reopen and roof revision. Deep comparison preserves both quotes and the exact acceptance reference. No external issue or sending tested. |
| MMM-215 | 96644f6 · Chromium release-flow.spec.ts covers manual entry, blocked release, correction, sign-off, layout, estimate, quote draft, offline reload and revision. |
| MMM-293 | 3147004 · tests-trial/two-session.spec.ts verifies exact pending note mutation and separate 40° roof edit across offline reload, data lock and same-operator sign-in. Real disposable PostgreSQL 17, simulated HTTP and operator authentication. |
| MMM-294 | 3147004, 96644f6 · Two syncs and identical RPC replay leave one new revision for each edit. Session A receives both. Full commercial history unchanged including $1,246.35 invoice, $200 payment and $1,046.35 balance. |
| MMM-295 | 96644f6 · Independent stock and cent checks at 45° and 30°, preserved history and offline reopen. Hosted and physical-device evidence outstanding. |

## Local sign-off across devices

| Issue | Paste-ready verification |
| --- | --- |
| MMM-270 | 4c12445 · Operator A signed manual measurement r1. After sync B displayed Draft and an explicit missing sign-off warning. B had no release or link records. Restoring A's encrypted backup recovered the exact release snapshot and takeoff link. Restoring B's backup left both absent. |
| MMM-283 | 4c12445 · Both restored material summaries retain the original measurement and takeoff IDs, 14 sheets and 99,708 mm of stock. Only A's summary contains the original release ID. B explicitly reports missing local sign-off and no approval for manufacture. |
| MMM-294 | 4c12445 · tests-trial/two-session.spec.ts compared A and B's complete takeoff, estimate and quote after sync, including 124,635 cents. The existing payment, invoice and replay checks still pass. Chromium sessions used disposable PostgreSQL 17.12 with simulated HTTP and authentication. Hosted staging and physical Android remain unverified for this change. |

Next ticket is MMM-294. Repeat the existing isolated staging preflight after the owner resolves public signup. Run hosted two-session replay only when preflight passes. MMM-298 physical Android close and relaunch follows that gate. MMM-305 supplier rules still block manufacturing use.
