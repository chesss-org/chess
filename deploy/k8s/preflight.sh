#!/usr/bin/env bash
set -Eeuo pipefail

CONTEXT="${SKAFFOLD_KUBE_CONTEXT:-${KUBE_CONTEXT:-minikube}}"
missing=()

k() { kubectl --context "$CONTEXT" "$@" >/dev/null 2>&1; }

k get crd httproutes.gateway.networking.k8s.io || missing+=('Gateway API CRDs (release eg)')
k -n chess get gateway chess || missing+=('Gateway chess (release gateway)')
k -n chess get statefulset redis || missing+=('StatefulSet redis (release redis)')
for secret in chess-secrets redis-credentials postgres-app; do
  k -n chess get secret "$secret" || missing+=("Secret $secret (release bootstrap or postgres)")
done

if [ ${#missing[@]} -gt 0 ]; then
  printf 'missing in context %s:\n' "$CONTEXT" >&2
  printf '  - %s\n' "${missing[@]}" >&2
  printf 'install the platform first: helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl apply\n' >&2
  exit 1
fi
