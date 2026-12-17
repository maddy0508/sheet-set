# Connected web build: sheetset

Project: `sheetset` (qhwistqrlgxyxyvxyqch), eu-west-1. Both Jobs migrations were applied to this clean hosted project on 17 Dec 2026. The separate project named sheet-set was not modified. The tracked mode file `apps/web/.env.sheetset` intentionally contains only the public API URL and publishable key (safe for browser distribution, not a service-role/secret key).

- `npm ci && npm run build:sheetset && npm run preview` opens the connected build. Serve only over HTTPS or localhost.
- Create the actual operator in Supabase Dashboard > Authentication > Users, then have the database administrator provision that exact UUID into `sheet_set_private.operator`. Disable public signups in Auth settings. No account is automatically created or provisioned.
- Sign in with email/password, verify the provisioned operator, explicitly link the device, and select Sync jobs to replay pending mutations. No automatic upload. The default `npm run build` is the unconfigured local prototype; it refuses to open an already-bound browser workspace.
- Auth tokens are memory-only and not stored by the app. Sign-out locks the UI and attempts scoped server logout. Session expires at or before one hour; reauthentication requires internet after expiry/reload. No refresh token persistence, password-reset UI, encrypted local storage or offline authenticated cold-start in this slice.
- Outbound sync only. No server pull, reconciliation, settings sync, cross-device data retrieval, or conflict resolution UI. Do not treat a completed replay as full synchronisation. No real business data until deployment/security testing is complete.
- The hosted migration ledger uses server application timestamps; keep GitHub migration contents authoritative and reconcile the timestamps before using automated Supabase CLI pushes.
- References: https://github.com/supabase/auth/blob/master/openapi.yaml ; https://supabase.com/docs/guides/getting-started/api-keys ; https://supabase.com/docs/guides/auth/sessions
