# Sheet Set preview update checklist

Target is the existing Sheet Set draft PR #1 branch `feat/jobs-local-workspace` in `maddy0508/sheet-set`. Do not push until the preview refresh is specifically approved. A Git update to this branch has previously triggered the Vercel alias `sheet-set-preview.vercel.app`; treat the push and preview update as one action. Vercel's deployment metadata calls this alias’s target “production” for that project. It is not a main merge, Supabase migration, staging sign-in rollout, or an app release.

## Prepare

- The observed remote base is `2d41d0b0bd2d7ee58e395a716a9ce440761bef41`, CI run #109. The Vercel alias was checked on the same source. The separate staging alias did not report a Git source SHA. Reconfirm both the branch head and alias when approval arrives.
- Use the exact tested candidate tree and a non-force update. If the remote head changed, reconcile changes and rerun tests before pushing. Review especially the capture package, offline browser restore, roof editor and linked quote records.
- Publish only tracked app source, tests, documentation and approved public attribution assets. The included Echuca Library-area photo is a 2015 public archive with source/licence shown, display-only. Do not upload scratch records, private credentials, real operator data, or media from jobs. Do not change the build environment, public signup, auth, migrations, Supabase, or production records for a preview experiment.
- Verify local and connected builds, unit tests and critical browser flows. Once authorised, verify both GitHub checks complete at the pushed SHA and the alias points at that same SHA. If the wrong source deploys or checks fail, report the state rather than treating it as release evidence or resetting the branch.

## Still separate

Synthetic tests and Chromium phone widths do not qualify physical Android/iOS, installed updates, physical print, hosted staging sign-in/sync or a customer deployment. No current measurement-grade aerial supplier is cleared; no live model accuracy, provider consent, manufacturing rules or final sheet outputs are approved. Operator evidence must still be verified and reviewed before using measurements or sending documents.

### Property context and capture replacement

- `tests/aerial-handoff.spec.ts`: at 390 px, delay the real bundled archive request, switch from job A to B and verify no late overlay on B. Return to A, simulate one failed fetch, retry and verify the archive displays. The separately opted-in provider case uses a mocked 503 followed by no data; it needs a local build with `VITE_ENABLE_MDBA_ARCHIVE_LOOKUP=true` and `TEST_MDBA_ARCHIVE_LOOKUP=true` on the test command. The standard build leaves the live archive lookup off.
- `tests/aerial-offline-fallback.spec.ts`: at 320 px, verify explicit imagery unavailability and the direct manual path. Close the tab with no network, reopen Maps, restore the exact vertices and pitch, and save to the same job.
- `tests/ai-outline.spec.ts`: a second local raster requires fresh calibration and permission, rejects the old model result by exact image identity, and cannot change the previous roof or quote history.
- `tests/roof-correction-quote.spec.ts`: enter through the mocked G-NAF address match, verify the same map instance during capture, then recalculate the synthetic quote and re-open it offline. The archival restore still downloads the original quote bytes unchanged.

The archive is a historical display layer, not current roof evidence. Mocked address/imagery responses and window widths do not qualify any real supplier, AI model or physical device.
