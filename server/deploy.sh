#!/bin/bash
# Creates or updates https://footballmath.pages.dev (site + family saving) and its database.
# Not needed for normal game releases: the site picks those up from GitHub Pages. SITE_SRC=… shows another copy, for previews. Safe to run again: it never drops data.
# Needs a Cloudflare API token (Cloudflare Pages: Edit, Workers Scripts: Edit, D1: Edit, Account Settings: Read), either in CF_TOKEN or added to
# requests to api.cloudflare.com by the environment (Claude Code network secret). Touches only the names below.
set -euo pipefail
cd "$(dirname "$0")"
NAME=football-math-save; SITE=footballmath; API=https://api.cloudflare.com/client/v4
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
# the Worker only runs the daily cleanup (Pages can't); it has no public address
cf -X PUT "$ACC/workers/scripts/$NAME" -F "metadata=$META;type=application/json" -F "worker.js=@worker.js;type=application/javascript+module" | get "'cleanup job uploaded'"
cf -X PUT "$ACC/workers/scripts/$NAME/schedules" -H 'Content-Type: application/json' -d '[{"cron":"17 9 * * *"}]' | get "'daily cleanup set'"
cf "$ACC/workers/scripts/$NAME/subdomain" -H 'Content-Type: application/json' -d '{"enabled":false,"previews_enabled":false}' | get "'cleanup job has no public address'"
# the site: game files + family saving at https://footballmath.pages.dev
SITE_SRC=${SITE_SRC:-https://speiser11.github.io/football-math/}
CONF="{\"compatibility_date\":\"2026-06-01\",\"d1_databases\":{\"DB\":{\"id\":\"$DB\"}},\"env_vars\":{\"SITE_SRC\":{\"type\":\"plain_text\",\"value\":\"$SITE_SRC\"}}}"
[ "$(cf "$ACC/pages/projects" | get "any(x['name']=='$SITE' for x in r)")" = True ] || cf "$ACC/pages/projects" -H 'Content-Type: application/json' -d "{\"name\":\"$SITE\",\"production_branch\":\"main\"}" | get "'site created'"
cf -X PATCH "$ACC/pages/projects/$SITE" -H 'Content-Type: application/json' -d "{\"deployment_configs\":{\"production\":$CONF}}" | get "'site settings saved'"
cf "$ACC/pages/projects/$SITE/deployments" -F 'manifest={}' -F branch=main -F "_worker.js=@worker.js;type=application/javascript+module" | get "'site: '+r['latest_stage']['name']+' '+r['latest_stage']['status']"
echo "https://$SITE.pages.dev  (game files from $SITE_SRC)"
