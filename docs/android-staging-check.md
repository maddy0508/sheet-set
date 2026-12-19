# Maddy’s Android trial · MMM-294 and MMM-298

**Hold until preflight passes.** The last read-only check of https://sheet-set-staging.vercel.app/ found that asset `/assets/index-CcsCxltE.js` pointed only to `hrxvvuzssgyfvawtskjm.supabase.co` and that public signup was enabled. No management token, authenticated Vercel or Supabase CLI, or pre-provisioned test operator credentials were available in the build environment. No auth changes, migrations or deployments were made on staging.

Before testing, confirm the project label **sheet-set-staging** and ID **hrxvvuzssgyfvawtskjm** together in management, disable public signup there, and run `npm run check:staging`. Confirm the existing staging alias serves the tested Git SHA and that its schema includes the commercial migration. Stop if any check fails. Use only a pre-provisioned synthetic operator. Do not enter credentials in evidence.

1. Record the SHA, Android model, Android and Chrome versions and test time. Use a fresh Chrome profile on the Android phone and an independent profile on a laptop. Use the staging URL above on both. Sign in as the same synthetic operator and link each device. Wait for offline startup readiness.
2. On Android create a synthetic job. Draw the 10,000 × 5,000 mm rectangle at 45°, fall 180°, elevation 0. Sign the manual measurement with synthetic field evidence. Use 762 mm cover, 50 mm stock allowance and $12.50/m without GST. Save the takeoff, estimate and draft quote. Expect 14 stock blanks, 99,708 mm and $1,246.35.
3. Sync both devices. Verify the laptop’s draft values and missing local sign-off warning. Check that no manufacturing approval is shown. Record the server revision and roof history length.
4. Put the phone into airplane mode with Wi-Fi off. Change pitch to 40°, save as a new draft revision and record its exact revision and time. Check that the laptop still has 45°. Reload offline and verify the reconnect lock conceals customer and roof data.
5. Close Chrome from Android’s recent apps, relaunch the same profile without clearing storage and reopen the staging URL while offline. Verify the lock again. Restore connectivity, sign in as the same operator and confirm the exact queued 40° revision before syncing.
6. Sync twice. Refresh the laptop and verify exactly one new roof revision, preserved original quote and no inherited release. An authorised tester should verify the same payload replay against staging and check the persisted revision count independently. Two button taps alone do not prove identical RPC replay.
7. Check narrow-screen search, document retrieval and encrypted restore in a separate empty linked test profile. Keep plaintext PDFs and backups private. Record failures, screenshots with synthetic data only, and before/after counts. Stop on a wrong backend, unlocked offline customer data, duplicate posting or changed historical amount.

Chromium viewport tests and disposable SQL results are separate from this physical-device record.
