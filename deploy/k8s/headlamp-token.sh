#!/usr/bin/env bash
set -Eeuo pipefail

CONTEXT="${KUBE_CONTEXT:-minikube}"
token="$(kubectl --context "$CONTEXT" -n kube-system get secret headlamp-admin-token -o jsonpath='{.data.token}' | base64 -d)"
if [ -z "$token" ]; then
  printf 'secret kube-system/headlamp-admin-token has no token yet; run: helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl -l name=headlamp apply\n' >&2
  exit 1
fi

if [ -t 1 ] && command -v pbcopy >/dev/null 2>&1; then
  printf '%s' "$token" | pbcopy
  printf 'Headlamp token copied to the clipboard; sign in at http://localhost:%s\n' "${HEADLAMP_PORT:-4466}" >&2
else
  printf '%s\n' "$token"
fi
