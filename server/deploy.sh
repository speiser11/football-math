#!/bin/bash
# Creates or updates the family-saving server (Cloudflare Worker + D1 database). Safe to run again: it never drops data.
# Needs a Cloudflare API token (Workers Scripts: Edit, D1: Edit, Account Settings: Read), either in CF_TOKEN or added to
# requests to api.cloudflare.com by the environment (Claude Code network secret). Touches only the names below.
set -euo pipefail
cd "$(dirname "$0")"
NAME=football-math-save; API=https://api.cloudflare.com/client/v4
AUTH=(); [ -n "${CF_TOKEN:-}" ] && AUTH=(-H "Authorization: Bearer $CF_TOKEN")
cf(){ curl -sS -m 60 "${AUTH[@]}" "$@"; }
get(){ python3 -c "import json,sys
d=json.load(sys.stdin)
if not d['success']: sys.exit('Cloudflare said: '+json.dumps(d['errors']))
r=d['result']; print($1)"; }
ACC="$API/accounts/$(cf "$API/accounts" | get "r[0]['id']")"
DB=$(cf "$ACC/d1/database?name=$NAME" | get "next((x['uuid'] for x in r if x['name']=='$NAME'),'')")
[ -n "$DB" ] || DB=$(cf "$ACC/d1/database" -H 'Content-Type: application/json' -d "{\"name\":\"$NAME\"}" | get "r['uuid']")
python3 -c "import json;print(json.dumps({'sql':open('schema.sql').read()}))" | cf "$ACC/d1/database/$DB/query" -H 'Content-Type: application/json' -d @- | get "'table ready'"
META="{\"main_module\":\"worker.js\",\"compatibility_date\":\"2026-06-01\",\"observability\":{\"enabled\":false},\"bindings\":[{\"type\":\"d1\",\"name\":\"DB\",\"id\":\"$DB\"}]}"
cf -X PUT "$ACC/workers/scripts/$NAME" -F "metadata=$META;type=application/json" -F "worker.js=@worker.js;type=application/javascript+module" | get "'server uploaded'"
cf -X PUT "$ACC/workers/scripts/$NAME/schedules" -H 'Content-Type: application/json' -d '[{"cron":"17 9 * * *"}]' | get "'daily cleanup set'"
cf "$ACC/workers/scripts/$NAME/subdomain" -H 'Content-Type: application/json' -d '{"enabled":true,"previews_enabled":false}' | get "'address on'"
echo "https://$NAME.$(cf "$ACC/workers/subdomain" | get "r['subdomain']").workers.dev"
