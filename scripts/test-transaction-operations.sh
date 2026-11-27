#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
container="pfm-operations-test-$$"
bootstrap="$(mktemp)"
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; rm -f "$bootstrap"; }
trap cleanup EXIT
# Không mở port, không mount dữ liệu thật; mọi dữ liệu chỉ tồn tại trong RAM.
docker run -d --rm --name "$container" --network none --tmpfs /var/lib/postgresql:rw,size=256m \
  -e POSTGRES_PASSWORD=pfm_test_only -e POSTGRES_DB=pfm_test postgres:18 >/dev/null
for attempt in {1..30}; do
  if docker exec "$container" pg_isready -U postgres -d pfm_test >/dev/null 2>&1; then break; fi
  sleep 1
done
cat > "$bootstrap" <<'SQL'
create schema auth;
create role authenticated noinherit;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
SQL
sed '/-- STORAGE:/,$d' supabase/migrations/0001_init_schema.sql >> "$bootstrap"
cat >> "$bootstrap" <<'SQL'
grant usage on schema public, auth to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema auth to authenticated;
SQL
for sql in "$bootstrap" supabase/migrations/0009_drop_transfer_to_account.sql \
  supabase/tests/operations-fixtures.sql supabase/migrations/0010_transaction_operations.sql \
  supabase/migrations/0010_transaction_operations.sql supabase/tests/transaction-operations.sql; do
  docker exec -i "$container" psql -q -U postgres -d pfm_test -v ON_ERROR_STOP=1 < "$sql"
done
