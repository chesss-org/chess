#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VALUES="$DIR/values"
source "$DIR/../secrets-lib.sh"
TOTAL_STEPS=13
STEP=0
START_TIME=$SECONDS

step() {
  STEP=$((STEP + 1))
  printf '\n\033[1;36m[%d/%d]\033[0m \033[1m%s\033[0m \033[2m(+%ds)\033[0m\n' "$STEP" "$TOTAL_STEPS" "$1" "$((SECONDS - START_TIME))"
}

info() {
  printf '  \033[2m->\033[0m %s\n' "$1"
}

ok() {
  printf '  \033[32mok\033[0m %s\n' "$1"
}

apply_with_retry() {
  for attempt in $(seq 1 30); do
    kubectl apply "$@" && return 0
    printf '  \033[33mapply failed (attempt %d/30)\033[0m, webhooks may still be starting; retrying in 5s\n' "$attempt"
    sleep 5
  done
  printf '  \033[31mapply failed after 30 attempts\033[0m\n' >&2
  return 1
}

trap 'printf "\n\033[1;31minstall failed at step %d/%d (%s) after %ds\033[0m\n" "$STEP" "$TOTAL_STEPS" "${CURRENT:-unknown}" "$((SECONDS - START_TIME))" >&2' ERR

if ! kubectl cluster-info >/dev/null 2>&1; then
  ctx="$(kubectl config current-context 2>/dev/null || echo none)"
  printf '\033[1;31mcannot reach a Kubernetes cluster\033[0m (currkent context: %s)\n' "$ctx" >&2
  printf 'start your cluster (e.g. minikube start / kind create cluster / Docker Desktop Kubernetes) and check: kubectl config get-contexts\n' >&2
  exit 1
fi
printf 'cluster: %s\n' "$(kubectl config current-context)"

OTEL_COLLECTOR_VERSION=0.175.1
ECK_OPERATOR_VERSION=3.5.0
STRIMZI_VERSION=1.3.1
HEADLAMP_VERSION=0.45.0
CERT_MANAGER_VERSION=v1.18.2
CNPG_CHART_VERSION=0.26.0
ENVOY_GATEWAY_VERSION=v1.5.0

CURRENT="helm repositories"
step "Configuring helm repositories"
helm repo add open-telemetry https://open-telemetry.github.io/opentelemetry-helm-charts
helm repo add elastic https://helm.elastic.co
helm repo add strimzi https://strimzi.io/charts/
helm repo add headlamp https://kubernetes-sigs.github.io/headlamp/
helm repo add jetstack https://charts.jetstack.io
helm repo add cnpg https://cloudnative-pg.github.io/charts
helm repo update
ok "repositories ready"

CURRENT="namespaces and credentials"
step "Preparing namespaces and credentials"
apply_infra_secrets
ok "namespaces and credentials ready from $SECRETS_FILE"

CURRENT="legacy telemetry"
step "Removing Prometheus, Grafana, Tempo, Loki and the single-tier collector"
for release in kube-prometheus-stack tempo loki otel-collector; do
  if helm status "$release" -n monitoring >/dev/null 2>&1; then
    helm uninstall "$release" -n monitoring --wait
    info "uninstalled $release"
  fi
done
kubectl -n monitoring delete configmap chess-dashboards --ignore-not-found >/dev/null
kubectl -n monitoring delete secret grafana-admin --ignore-not-found >/dev/null
if kubectl get crd httproutes.gateway.networking.k8s.io >/dev/null 2>&1; then
  kubectl -n monitoring delete httproute grafana --ignore-not-found >/dev/null
fi
if kubectl get crd prometheusrules.monitoring.coreos.com >/dev/null 2>&1; then
  kubectl -n monitoring delete prometheusrule chess --ignore-not-found >/dev/null
  kubectl -n chess delete podmonitor postgres --ignore-not-found >/dev/null
  info "monitoring.coreos.com CRDs are kept; down.sh --platform removes them"
fi
pvcs="$(kubectl -n monitoring get pvc -o name 2>/dev/null | grep -E 'prometheus|alertmanager|grafana' || true)"
if [ -n "$pvcs" ]; then
  info "old metric volumes kept, delete when no longer needed: kubectl -n monitoring delete $(echo $pvcs)"
fi
ok "legacy telemetry removed"

CURRENT="operators"
step "Installing ECK $ECK_OPERATOR_VERSION and Strimzi $STRIMZI_VERSION"
helm upgrade --install elastic-operator elastic/eck-operator \
  --namespace elastic-system --create-namespace --version "$ECK_OPERATOR_VERSION" --wait
helm upgrade --install strimzi strimzi/strimzi-kafka-operator \
  --namespace strimzi-system --create-namespace --version "$STRIMZI_VERSION" \
  --set "watchNamespaces={monitoring}" --wait
ok "operators ready"

CURRENT="kafka and elastic"
step "Creating Kafka, Elasticsearch and Kibana"
apply_with_retry -k "$DIR/telemetry"
info "waiting up to 600s for kafka/telemetry"
kubectl -n monitoring wait kafka.kafka.strimzi.io/telemetry --for=condition=Ready --timeout=600s
info "waiting up to 600s for elasticsearch"
kubectl -n monitoring wait elasticsearch.elasticsearch.k8s.elastic.co/elasticsearch --for=jsonpath='{.status.phase}'=Ready --timeout=600s
ok "kafka and elasticsearch ready"

CURRENT="elastic retention"
step "Applying ILM retention policies"
ES_ADMIN_PASSWORD="$(kubectl -n monitoring get secret elasticsearch-es-elastic-user -o jsonpath='{.data.elastic}' | base64 -d)"
kubectl -n monitoring exec -i elasticsearch-es-default-0 -c elasticsearch -- \
  env ES_URL=http://localhost:9200 ES_REPLICAS=0 ES_USER=elastic ES_PASSWORD="$ES_ADMIN_PASSWORD" sh -s \
  <"$DIR/../../../apps/backend/observability/elastic/setup.sh" >/dev/null
ok "retention: logs 7d, traces 3d, metrics 15d"

CURRENT="otel collectors"
step "Installing otel-agent (DaemonSet), otel-cluster and otel-gateway (Deployments) $OTEL_COLLECTOR_VERSION"
helm upgrade --install otel-agent open-telemetry/opentelemetry-collector \
  --namespace monitoring --version "$OTEL_COLLECTOR_VERSION" \
  -f "$VALUES/otel-agent.yaml" --wait
helm upgrade --install otel-cluster open-telemetry/opentelemetry-collector \
  --namespace monitoring --version "$OTEL_COLLECTOR_VERSION" \
  -f "$VALUES/otel-cluster.yaml" --wait
helm upgrade --install otel-gateway open-telemetry/opentelemetry-collector \
  --namespace monitoring --version "$OTEL_COLLECTOR_VERSION" \
  -f "$VALUES/otel-gateway.yaml" --wait
ok "otel collectors ready"

CURRENT="headlamp"
step "Installing headlamp $HEADLAMP_VERSION"
helm upgrade --install headlamp headlamp/headlamp \
  --namespace kube-system --version "$HEADLAMP_VERSION" \
  -f "$VALUES/headlamp.yaml" --wait
ok "headlamp ready"

CURRENT="kibana saved objects"
step "Importing Kibana dashboard and ES|QL alert rules"
info "waiting up to 600s for kibana"
kubectl -n monitoring wait kibana.kibana.k8s.elastic.co/kibana --for=jsonpath='{.status.health}'=green --timeout=600s
KIBANA_LOCAL_PORT=15601
kubectl -n monitoring port-forward svc/kibana-kb-http "$KIBANA_LOCAL_PORT:5601" >/dev/null 2>&1 &
KIBANA_PF_PID=$!
KIBANA_URL="http://localhost:$KIBANA_LOCAL_PORT" KIBANA_USER=elastic KIBANA_PASSWORD="$ES_ADMIN_PASSWORD" \
  sh "$DIR/../../../apps/backend/observability/kibana/import.sh" || { kill "$KIBANA_PF_PID"; false; }
kill "$KIBANA_PF_PID"
ok "kibana: 5 dashboards and 5 rules imported"

CURRENT="cert-manager"
step "Installing cert-manager $CERT_MANAGER_VERSION"
helm upgrade --install cert-manager jetstack/cert-manager \
  --namespace cert-manager --create-namespace --version "$CERT_MANAGER_VERSION" \
  --set crds.enabled=true --wait
ok "cert-manager ready"

CURRENT="cloudnative-pg operator"
step "Installing cloudnative-pg $CNPG_CHART_VERSION"
helm upgrade --install cnpg cnpg/cloudnative-pg \
  --namespace cnpg-system --create-namespace --version "$CNPG_CHART_VERSION" --wait
ok "cloudnative-pg ready"

CURRENT="envoy gateway"
step "Installing envoy gateway $ENVOY_GATEWAY_VERSION"
helm upgrade --install eg oci://docker.io/envoyproxy/gateway-helm \
  --namespace envoy-gateway-system --create-namespace --version "$ENVOY_GATEWAY_VERSION" --wait
apply_with_retry -f "$DIR/gateway/gateway-class.yaml"
apply_with_retry -f "$DIR/gateway/ui-routes.yaml"
ok "envoy gateway ready"

CURRENT="postgres cluster"
step "Creating postgres cluster"
apply_with_retry -k "$DIR/../postgres"
info "waiting up to 600s for cluster chess/postgres to become Ready"
kubectl -n chess wait cluster.postgresql.cnpg.io/postgres --for=condition=Ready --timeout=600s
ok "postgres ready"

trap - ERR
printf '\n\033[1;32mPlatform install complete in %ds\033[0m\n' "$((SECONDS - START_TIME))"
printf '\nNamespaces:\n'
kubectl get pods -A --no-headers 2>/dev/null | awk '{c[$1]++; if ($4 != "Running" && $4 != "Completed") n[$1]++} END {for (ns in c) printf "  %-24s %d pods, %d not running\n", ns, c[ns], n[ns]}' | sort
printf '\nNext steps:\n'
printf '  Kibana:            http://kibana.localhost (user elastic)\n'
printf '  Kibana password:   kubectl -n monitoring get secret elasticsearch-es-elastic-user -o jsonpath="{.data.elastic}" | base64 -d; echo\n'
printf '  Headlamp:          http://headlamp.localhost\n'
printf '  Pod overview:      kubectl get pods -A\n'
