#!/usr/bin/env bash
# Runs the database permission suite against a DISPOSABLE PostgreSQL (CI only).
set -euo pipefail
case "${PGHOST:-}" in localhost|127.0.0.1) ;; *) echo "Refusing: PGHOST must be localhost (disposable DB)"; exit 2;; esac
P="psql -v ON_ERROR_STOP=1 -q"
$P -f tests/rls/ci_auth_stub.sql
for f in $(ls drizzle/migrations/*.sql | sort); do echo "apply $f"; $P -f "$f"; done
$P -f tests/rls/ci_seed_owner.sql
psql -v ON_ERROR_STOP=1 -A -F '|' -f tests/rls/least_privilege.sql | tee /tmp/rls_out.txt
grep '^FAIL|' /tmp/rls_out.txt && { echo "RLS assertions failed"; exit 1; } || true
line=$(grep -E '^[0-9]+\|[0-9]+$' /tmp/rls_out.txt | tail -1)
passed=${line%|*}; total=${line#*|}
echo "RLS: $passed/$total passed"
[ "$total" -gt 0 ] && [ "$passed" = "$total" ]
