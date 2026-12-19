#!/usr/bin/env bash
set -euo pipefail
# Destructive bootstrap only on a dedicated disposable CI database.
test "${CI:-}" = true || { echo 'Run only in the disposable CI database'; exit 1; }
psql -X -v ON_ERROR_STOP=1 -f tests/database/bootstrap.sql
shopt -s nullglob
migrations=(supabase/migrations/*.sql)
for migration in "${migrations[@]}"; do
 if [[ "$migration" == *job_change_cursor.sql ]]; then
  psql -X -v ON_ERROR_STOP=1 -f tests/database/cursor-upgrade-fixture.sql
  psql -X -v ON_ERROR_STOP=1 -f "$migration"
  psql -X -v ON_ERROR_STOP=1 -f tests/database/cursor-upgrade-check.sql
  psql -X -v ON_ERROR_STOP=1 -f tests/database/cursor-rollback.sql
  psql -X -v ON_ERROR_STOP=1 -f "$migration"
  psql -X -v ON_ERROR_STOP=1 -f tests/database/cursor-upgrade-check.sql
  psql -X -v ON_ERROR_STOP=1 -c 'delete from public.jobs; delete from public.customers; delete from public.properties; delete from sheet_set_private.operator;'
 else
  psql -X -v ON_ERROR_STOP=1 -f "$migration"
 fi
done
psql -X -v ON_ERROR_STOP=1 -f tests/database/access.sql
psql -X -v ON_ERROR_STOP=1 -f tests/database/jobs.sql

psql -X -v ON_ERROR_STOP=1 -f tests/database/cursor.sql
