#!/bin/sh
set -eu

KIBANA_URL="${KIBANA_URL:-http://localhost:5601}"
KIBANA_USER="${KIBANA_USER:-}"
KIBANA_PASSWORD="${KIBANA_PASSWORD:-}"
DIR="${DIR:-$(cd "$(dirname "$0")" && pwd)}"
WAIT_SECONDS="${WAIT_SECONDS:-300}"

kb() {
  if [ -n "$KIBANA_USER" ]; then
    curl -sS -u "$KIBANA_USER:$KIBANA_PASSWORD" -H 'kbn-xsrf: true' "$@"
  else
    curl -sS -H 'kbn-xsrf: true' "$@"
  fi
}

waited=0
until kb "$KIBANA_URL/api/status" 2>/dev/null | grep -q '"level":"available"'; do
  if [ "$waited" -ge "$WAIT_SECONDS" ]; then
    echo "kibana at $KIBANA_URL not available after ${WAIT_SECONDS}s" >&2
    exit 1
  fi
  sleep 5
  waited=$((waited + 5))
done

import() {
  file=$1
  out=$(kb -X POST "$KIBANA_URL/api/saved_objects/_import?overwrite=true" -F "file=@$file")
  if ! echo "$out" | grep -q '"success":true'; then
    echo "import of $(basename "$file") failed: $out" >&2
    exit 1
  fi
  echo "imported $(basename "$file")" >&2
  echo "$out"
}

import "$DIR/chess-dashboards.ndjson" >/dev/null

result=$(import "$DIR/chess-alerts.rules.ndjson")
for id in $(echo "$result" | grep -o '"type":"alert","id":"[^"]*"' | cut -d'"' -f8); do
  code=$(kb -o /dev/null -w '%{http_code}' -X POST "$KIBANA_URL/api/alerting/rule/$id/_enable")
  case "$code" in
    2*) echo "enabled rule $id" >&2 ;;
    *) echo "enabling rule $id failed: HTTP $code" >&2; exit 1 ;;
  esac
done
