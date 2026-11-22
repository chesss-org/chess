---
name: verify
description: Check the platform apps and the chess envs (chess-dev, chess-stage) on the local minikube cluster run by Argo CD, and drive them through the Envoy gateway
---

# Verify on the local cluster

Context is `minikube`. Commands from the repo root. Everything comes from Argo CD: root `Application platform` (from `main`, `deploy/k8s/platform/argocd/`, one app per tool, sync waves) and `ApplicationSet chess` (`chess-dev` <- branch `dev`, `chess-stage` <- `main`, path `deploy/k8s/overlays/<env>`). The cluster is bootstrapped by hand (`deploy/k8s/README.md`, Bootstrap): `helm install argo-cd`, Secret `argocd/chess-repo`, `kubectl apply -f deploy/k8s/platform/root.yaml`.

```bash
minikube status
helm --kube-context minikube ls -n argocd                           # argo-cd present? else bootstrap by hand (README)
kubectl --context minikube -n argocd get applications               # SYNC Synced, HEALTH Healthy per tool and env
kubectl --context minikube -n argocd get application platform -o jsonpath='{.status.operationState.message}'   # which wave the root waits on
kubectl --context minikube -n argocd get application chess-dev -o jsonpath='{.status.conditions}'   # repo or render errors
```

`Repository not found` / `authentication required`: the repo is private and `argocd/chess-repo` is missing; the user creates it from the deploy key (README, Bootstrap). Never read Secret values or Secret Manager versions.

## Unpushed changes

Argo CD only sees what is pushed. To check local manifests, render and diff: `kubectl kustomize deploy/k8s/overlays/dev | kubectl --context minikube diff --server-side -f -`. Applying by hand is reverted by self-heal; for a throwaway check use `--server-side --field-manager=argocd-controller` so Argo CD can adopt the objects later.

Platform apps unpushed: render what the Application would and dry-run it, e.g. `helm template eg oci://docker.io/envoyproxy/gateway-helm --version v1.5.0 -n envoy-gateway-system | kubectl --context minikube apply --server-side --dry-run=server -f -`, `-f deploy/k8s/platform/values/<tool>.yaml` for apps with a values file, `kubectl kustomize deploy/k8s/platform/telemetry` or `-f deploy/k8s/platform/<folder>` for the plain ones. Health overrides: `argocd admin settings resource-overrides health <object.yaml> --argocd-cm-path <cm.yaml>` inside `argocd-application-controller-0`.

Images: overlays start at tag `local`; without CI build them into the node (`eval "$(minikube -p minikube docker-env)"`, then `docker build ... -t ghcr.io/danyla1203/chess-<image>:local .`, see `deploy/k8s/README.md`). `IfNotPresent` uses the node's image.

## Reach the services

The gateway proxy Service is `envoy-gateway-system/chess-gateway`. With `minikube tunnel` (user runs it, needs sudo) it is on `127.0.0.1:80`; without it, port-forward for scripted checks:

```bash
kubectl --context minikube -n envoy-gateway-system port-forward svc/chess-gateway 18090:80 &
curl localhost:18090/api/health/ready -H 'Host: dev.chess.localhost'      # core: {"redis":"up","database":"up"}
curl localhost:18090/ -H 'Host: stage.chess.localhost'                    # frontend
curl localhost:18090/ -H 'Host: argocd.localhost'                         # Argo CD UI
```

Routing per env: `/api/*` -> core with the prefix stripped, `/socket.io` -> core, the rest -> frontend. Socket.IO is websocket-only; test with a curl `Upgrade: websocket` to `/socket.io/?EIO=4&transport=websocket`, expect 101.

Secrets: `kubectl -n chess-dev get externalsecret` (all `SecretSynced`), `kubectl get clustersecretstore gcp` (`Ready`; GKE only, on minikube it is not Ready and `chess-third-party` / `ghcr-pull` do not sync).

Core pod direct: container port is `9200`, not 3000 (`port-forward pod/core-... 18081:9200`).

## Flows worth driving

- Redis outage: `kubectl -n chess-dev scale statefulset/redis --replicas=0` (Argo CD self-heal scales it back within its reconcile interval, so check fast or pause auto-sync), then `/api/health/ready` returns 503 `{"redis":"down",...}` in ~1s, pods go 0/1, logs show `redis error` per client and `redis reconnected` after it is back.
- Promotion: stage runs the same image tags as dev after the `promote/stage` PR (opened by CI on every dev deploy) merges; `kubectl -n chess-stage get deploy -o wide` shows the tags.
- Add or remove a tool: delete its file in `deploy/k8s/platform/argocd/` on `main`; within a minute the Application and, through its finalizer, its resources are gone. Restoring the file reinstalls it.
- telemetry-init: its hook Jobs run only when its chart changes; after wiping Elasticsearch sync it by hand. `kubectl -n monitoring logs job/elastic-setup`, `job/kibana-import`.

## Startup races

Cold start: after `minikube start` every pod comes back without init waits; core and game-svc tolerate missing Redis/Postgres, migrate is retried by the kubelet. First sync of a new env uses sync waves: ExternalSecrets (-2), Postgres and Redis (-1), apps (0). A new cluster's platform installs by the root's waves (-10 project, -5 namespace, -3 operators, -2 gateway and secret store, -1 telemetry, 0 collectors and envs, 1 otel-gateway and UI routes, 2 argo-cd); a wave starts once the previous one is Healthy.

## Headlamp

`kubectl --context minikube -n kube-system create token headlamp-admin --duration=8h | pbcopy` (short-lived token of `kube-system/headlamp-admin`, cluster-admin), sign in at http://headlamp.localhost.

## Gotchas

- zsh does not word-split `$K` holding a command; use a shell function `K() { kubectl --context minikube -n chess-dev "$@"; }`.
- The old namespace `chess` (pre-Argo CD env) is unmanaged and scaled to zero; do not verify against it.
- Gateway `Programmed=False AddressNotAssigned` is normal without `minikube tunnel`; the Gateway health override in `values/argo-cd.yaml` reports it Healthy so the waves continue.
