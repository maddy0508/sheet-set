#!/usr/bin/env bash
set -euo pipefail
# Destructive bootstrap only on a dedicated disposable CI database.
test "${CI:-}" = true || { echo 'Run only in the disposable CI database'; exit 1; }
psql -X -v ON_ERROR_STOP=1 -f tests/database/bootstrap.sql
shopt -s nullglob
migrations=(supabase/migrations/*.sql)
for migration in "${migrations[@]}"; do psql -X -v ON_ERROR_STOP=1 -f "$migration"; done
psql -X -v ON_ERROR_STOP=1 -f tests/database/jobs.sql
