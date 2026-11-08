#!/usr/bin/env bash
set -Eeuo pipefail

CONTEXT="${KUBE_CONTEXT:-minikube}"
PORT="${CHESS_PUBLIC_PORT:-18080}"
HEADLAMP_PORT="${HEADLAMP_PORT:-4466}"

forward() {
  local namespace=$1 service=$2 ports=$3
  while true; do
    kubectl --context "$CONTEXT" -n "$namespace" port-forward "svc/$service" "$ports" || true
    printf 'port-forward to svc/%s ended, reconnecting in 2s\n' "$service" >&2
    sleep 2
  done
}

stop() {
  local pid
  for pid in $(jobs -p); do
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
  done
  exit 0
}

trap stop INT TERM

for host in chess.localhost api.chess.localhost kibana.localhost headlamp.localhost; do
  printf '  http://%s:%s\n' "$host" "$PORT"
done
printf '  http://localhost:%s (Headlamp)\n' "$HEADLAMP_PORT"

forward envoy-gateway-system chess-gateway "$PORT:80" &
forward kube-system headlamp "$HEADLAMP_PORT:80" &
wait
