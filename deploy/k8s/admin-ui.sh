#!/usr/bin/env bash
set -uo pipefail

forward() {
  while true; do
    kubectl -n "$1" port-forward "svc/$2" "$3" >/dev/null
    sleep 2
  done
}

trap 'kill 0' EXIT

forward envoy-gateway-system chess-gateway 8090:80 &
forward argocd argocd-server 8080:80 &
forward monitoring kibana-kb-http 5601:5601 &
forward kube-system headlamp 4466:80 &

echo "context   $(kubectl config current-context)"
echo "dev       http://dev.chess.localhost:8090"
echo "stage     http://stage.chess.localhost:8090"
echo "Argo CD   http://localhost:8080"
echo "Kibana    http://localhost:5601"
echo "Headlamp  http://localhost:4466"
echo "Ctrl+C stops all"
wait
