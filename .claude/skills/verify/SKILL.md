---
name: verify
description: Run the chess stack on the local minikube cluster with helmfile + skaffold and drive it through the Envoy gateway
---

# Verify on the local cluster

Context is `minikube` (pinned in `skaffold.yaml` and the helmfile default). Commands from the repo root.

```bash
minikube status
helm --kube-context minikube ls -A                       # platform present? else:
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl apply
skaffold run                                             # cache hit ~12s; full build several minutes
```

## Reach the services

The gateway proxy Service is `envoy-gateway-system/chess-gateway` (fixed by `EnvoyProxy chess`). Its LoadBalancer stays `<pending>` on minikube; skaffold forwards it to `127.0.0.1:18080` (`skaffold dev`, `skaffold run --port-forward=user`), or run `deploy/k8s/forward.sh` (background it when scripting):

```bash
curl localhost:18080/health/ready -H 'Host: api.chess.localhost' # core
curl localhost:18080/ -H 'Host: chess.localhost'                 # frontend
```

Envoy ignores the port in `Host`, so `http://chess.localhost:18080` works in a browser. The frontend bundle is built for `:18080` (`CHESS_PUBLIC_PORT`).

Socket.IO is websocket-only (polling returns `Transport unknown`); test with a curl `Upgrade: websocket` to `/socket.io/?EIO=4&transport=websocket`, expect 101.

Core pod direct: container port is `9200`, not 3000 (`port-forward pod/core-... 18081:9200`).

## Flows worth driving

- Redis outage: `kubectl -n chess scale statefulset/redis --replicas=0`, then `/health/ready` should return 503 `{"redis":"down",...}` in ~1s, pods go 0/1, logs show `redis error` per client and `redis reconnected` after scaling back to 1.

## Startup races

Cold start check: `kubectl -n chess scale statefulset/redis --replicas=0 && kubectl -n chess rollout restart deploy/core deploy/game-svc`; new pods are `Running 0/1` with 0 restarts (core `/health/live` 200, `/health/ready` 503 `redis: down`); scale Redis back to 1 and they go Ready within a few seconds. There are no init waits: core and game-svc tolerate missing Redis/Postgres, migrate is retried by the kubelet.

## Secrets

All generated in-cluster by the helmfile `bootstrap` release (`lookup` keeps values across upgrades) and CloudNativePG (`postgres-app`). Third-party keys: `deploy/k8s/secrets.local.yaml` (from `secrets.local.example.yaml`), then `helmfile ... -l name=bootstrap apply`. Never read `secrets.local.yaml`.

## Headlamp

`deploy/k8s/headlamp-token.sh` (token of `kube-system/headlamp-admin`, cluster-admin), sign in at http://localhost:4466 (forwarded by `skaffold dev` and `forward.sh`) or http://headlamp.localhost:18080.

## Gotchas

- zsh does not word-split `$K` holding a command; use a shell function `K() { kubectl --context minikube -n chess "$@"; }`.
- `skaffold run` re-rolls every Deployment each time (new `skaffold.dev/run-id` pod label) even on a cache hit.
