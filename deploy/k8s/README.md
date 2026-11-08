# Kubernetes platform

`platform/helmfile.yaml.gotmpl` declares everything the chess services need, except the services themselves:

| Component                         | Namespace              | What it is for                                                                                                                |
| --------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `otel-agent` (OTel Collector)     | `monitoring`           | DaemonSet. Tails pod stdout from `/var/log/pods`, receives OTLP traces/metrics from pods on its node, collects node and container metrics (`kubeletstats`, `hostmetrics`), adds k8s metadata, produces to Kafka |
| `otel-cluster` (OTel Collector)   | `monitoring`           | Deployment, 1 replica. Cluster-wide state (`k8s_cluster`), Kubernetes events (`k8s_events`) and the CloudNativePG metrics port (`prometheus/cnpg`), produces to Kafka |
| Strimzi + `Kafka telemetry`       | `strimzi-system`, `monitoring` | KRaft Kafka (1 node locally). Topics `otlp_logs`, `otlp_spans`, `otlp_metrics`, 6 partitions, 24h or 320 MiB per partition retention. Buffer between agents and storage |
| `otel-gateway` (EDOT Collector)   | `monitoring`           | Deployment, 2 replicas. Consumes Kafka (one consumer group per signal), runs `elasticapm`, writes to Elasticsearch |
| ECK + `Elasticsearch`, `Kibana`   | `elastic-system`, `monitoring` | Storage and UI for logs, traces and metrics (APM, Discover, dashboards). ILM: logs 7d, traces 3d, metrics 15d                    |
| Headlamp                          | `kube-system`          | Web UI for pods, deployments, events, logs and exec                                                                           |
| cert-manager                      | `cert-manager`         | TLS certificates for the gateway (no longer needed by any operator; kept for HTTPS listeners)                                 |
| CloudNativePG + `Cluster`         | `cnpg-system`, `chess` | Postgres with automatic failover; generates the `postgres-app` secret (`uri`) the apps read `DATABASE_URL` from                  |
| Envoy Gateway + `GatewayClass eg` | `envoy-gateway-system` | Gateway API implementation that exposes `core` (REST and WebSockets) and the frontend outside the cluster                    |
| Kibana saved objects              | `monitoring`           | 5 **Chess** dashboards and the same 5 alerts as ES\|QL rules, imported from `apps/backend/observability/kibana/`              |

Requires `kubectl`, `helm`, `helmfile`, `kustomize`, `skaffold` and a cluster with a default StorageClass (`brew install helmfile skaffold kustomize`; optional `helm plugin install https://github.com/databus23/helm-diff` for diff-only upgrades). For local work, `kind` or `k3d` is enough.

Everything here lives at the repo root (`deploy/`), not inside an app, and every command below runs from the repo root. Credentials are generated inside the cluster by the `bootstrap` chart and CloudNativePG; the only local file is the optional, gitignored `deploy/k8s/secrets.local.yaml` for third-party keys (see [Secrets and variables](#secrets-and-variables)).

```bash
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl apply          # install/upgrade what changed (needs helm-diff)
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl sync           # same without helm-diff: upgrades every release
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl diff           # what would change
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl -l name=otel-gateway apply   # one release
KUBE_CONTEXT=kind-chess helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl apply   # another cluster
```

### Helmfile layout

| Release | Chart | Needs | Notes |
| --- | --- | --- | --- |
| `bootstrap` | `platform/charts/bootstrap` | – | Namespaces `chess`, `monitoring`; Secrets `redis-credentials`, `chess-secrets`, `otel-writer-user`, `otel-writer-role`. Passwords are generated once (`randAlphaNum`) and reused on every upgrade (`lookup`); everything carries `helm.sh/resource-policy: keep`, so an uninstall never deletes credentials or the app namespace. Values: `../secrets.local.yaml` if present |
| `cert-manager`, `elastic-operator`, `cnpg`, `eg` | upstream charts, versions pinned in the helmfile | – | Operators install in parallel |
| `strimzi` | `strimzi/strimzi-kafka-operator` | `bootstrap` | Creates RoleBindings in the watched namespace `monitoring`, so it must start after `bootstrap` created it |
| `headlamp` | `headlamp/headlamp` | – | `extraManifests`: ServiceAccount `headlamp-admin`, ClusterRoleBinding `headlamp-admin` (`cluster-admin`) and its long-lived token Secret `headlamp-admin-token`; `postsync` waits until the token is filled in. The Headlamp pod's own ServiceAccount stays unbound |
| `telemetry` | `platform/telemetry` (kustomize, wrapped as a chart by helmfile/chartify) | `bootstrap`, ECK, Strimzi | `postsync` hooks wait until Kafka and Elasticsearch are Ready |
| `telemetry-init` | `platform/charts/telemetry-init` | `telemetry` | `post-install`/`post-upgrade` hook Jobs: `elastic-setup` (ILM, component templates, `chess-alerts-history`) then `kibana-import` (dashboards, rules, enable). Scripts come from `apps/backend/observability/` through `--set-file` into a ConfigMap |
| `otel-agent`, `otel-cluster` | `open-telemetry/opentelemetry-collector` | `telemetry` | |
| `otel-gateway` | same | `telemetry-init` | Starts after the ILM templates exist, so the first backing indices already carry the retention policy |
| `gateway` | `platform/gateway` (plain manifests) | `bootstrap`, `eg` | `GatewayClass eg`, `Gateway chess` + `EnvoyProxy chess` (fixed proxy Service name `envoy-gateway-system/chess-gateway`), Kibana and Headlamp routes |
| `redis` | `redis/` (kustomize) | `bootstrap` | `postsync` waits for the StatefulSet rollout; kept out of skaffold so app deploys never restart it |
| `postgres` | `postgres/` (kustomize) | `bootstrap`, `cnpg` | `postsync` waits for `Cluster` Ready |

- `needs` replaces the step order of the old script; independent releases install concurrently.
- No release uses `takeOwnership`: with it, helm-diff resolves every kind in the chart against the API, so on a fresh cluster the `gateway` diff fails before `eg` has installed the Gateway API CRDs (`disableValidationOnInstall` only skips validation, not that lookup). To adopt objects created outside Helm, run once `helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl -l name=<release> sync --args --take-ownership` (`sync` skips the diff) instead of keeping the flag in the file.
- `lookup` only reads the cluster during a real install/upgrade. `helmfile diff` and `helm template` cannot see the existing Secrets, so the `bootstrap` diff always shows them as changed (contents suppressed); the upgrade itself keeps the values. With `-l` on a fresh cluster add `--include-needs`, or `bootstrap` does not run.
- Nothing checks prerequisites any more (context, node readiness, default StorageClass, Docker memory): the pinned `kubeContext` refuses other clusters, a missing StorageClass shows up as Pending PVCs in the `postsync` waits.
- The Jobs run inside the cluster with the `elastic` password from `elasticsearch-es-elastic-user`; nothing needs a port-forward from the laptop. They rerun on every upgrade of `telemetry-init`; with `helmfile apply` that is only when a script or value changes. Logs: `kubectl -n monitoring logs job/elastic-setup`, `job/kibana-import`.
- `KUBE_CONTEXT` (default `minikube`) pins the kube context for every release and hook.
- The Gateway lives in the platform, not in skaffold: Kibana and Headlamp routes attach to it, so it must exist without the apps, and `skaffold delete` / Ctrl-C in `skaffold dev` must not tear down the proxy every UI goes through. Apps only own their `HTTPRoute`s (Gateway API role split: cluster operator owns the Gateway, app teams own routes).

## Chess services

`apps/` deploys the backend and the frontend into the `chess` namespace:

| Workload   | Kind                                      | Replicas | Notes                                                                                                                 |
| ---------- | ----------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| `redis`    | StatefulSet                               | 1        | AOF every second, `noeviction`, 5 Gi volume. Holds live games, read models and `{chess}:events`; must not lose writes |
| `core`     | Deployment + Service + HPA + PDB          | 1        | REST + Socket.IO on port 9200. Init container runs `prisma migrate deploy`                                            |
| `game-svc` | Deployment + headless Service + HPA + PDB | 1        | gRPC commands on port 50051 (`game-svc-grpc`, `clusterIP: None`); HTTP health on 9300; gRPC readiness probe |
| `frontend` | Deployment + Service + HTTPRoute          | 1        | Next.js standalone server on port 3000 (Service port 80). Probes on `/`. Served on host `chess.localhost`             |
| `core`     | HTTPRoute (`apps/gateway.yaml`)           | –        | Attaches to the platform Gateway `chess` (HTTP port 80). `/socket.io` has no request timeout so WebSockets stay open; other routes time out at 30s |

`DATABASE_URL` comes from the `postgres-app` secret (key `uri`), which CloudNativePG generates for the `Cluster` named `postgres` (database and owner `chess`) and owns, so deleting the `Cluster` deletes it. To use a managed database instead, create a secret named `postgres-app` with a `uri` key and disable the `postgres` release (`helmfile ... -l name!=postgres apply`).

### Local cluster (minikube)

```bash
minikube start --cpus 8 --memory 11g        # docker driver
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl apply   # platform, once
skaffold dev                         # watch loop: rebuild, redeploy, stream logs, forward the gateway to 127.0.0.1:18080; Ctrl-C deletes the apps
skaffold run --port-forward=user     # build + deploy once, then keep the gateway forward open until Ctrl-C
skaffold run                         # build + deploy, no forward (use deploy/k8s/forward.sh)
deploy/k8s/forward.sh                # gateway forward on its own (platform UIs without skaffold), reconnects when the envoy pod restarts
deploy/k8s/headlamp-token.sh         # Headlamp sign-in token (copied to the clipboard in a terminal)
skaffold build --file-output /tmp/chess-build.json && skaffold deploy -a /tmp/chess-build.json   # build once, redeploy without rebuilding
CHESS_WEB_HOST=play.example.test CHESS_API_HOST=api.example.test skaffold run   # other hosts (frontend rebuild)
skaffold run --kube-context kind-chess   # another cluster (the config pins minikube)
```

`=user` forwards only the entries in `skaffold.yaml` (gateway on 18080, Headlamp on 4466); a bare `--port-forward` also forwards every Service (core, frontend, game-svc) on random ports. With the forward running: http://chess.localhost:18080 (frontend), http://api.chess.localhost:18080 (core), http://kibana.localhost:18080, http://headlamp.localhost:18080; Headlamp also directly on http://localhost:4466. Browsers resolve `*.localhost` to `127.0.0.1`; Envoy matches the host without the port.

Why port 18080 on `127.0.0.1` and not 80: on the minikube docker driver the gateway's `LoadBalancer` Service stays `<pending>` (Gateway condition `Programmed=False AddressNotAssigned`, harmless) and the node IP is not routable from macOS, so something on the laptop must forward. macOS lets an unprivileged process bind port 80 only on `0.0.0.0`, which would publish the cluster (Headlamp with a `cluster-admin` token, Kibana, the API) to the whole LAN. Alternatives:

| Option | Pros | Cons |
| --- | --- | --- |
| skaffold `portForward` / `forward.sh` (chosen) | No root, loopback only, starts with `skaffold dev`, reconnects (kubectl notices a restarted envoy pod only on the next connection, so exactly one request fails, then it re-forwards) | Port in every URL; kubectl port-forward tunnels through the API server (fine locally, not for load tests); if 18080 is busy skaffold picks a random port and the bundle hosts no longer match |
| `minikube tunnel` + `CHESS_PUBLIC_PORT=80` | Real LoadBalancer IP, `http://chess.localhost`, closer to a cloud LB | Asks for `sudo` (ports < 1024), another foreground process |
| `--address 0.0.0.0` port 80 | No port in URLs | Exposes the cluster to the LAN |

The port is baked into the frontend bundle (`CHESS_PUBLIC_PORT`, default `18080`, rebuilt on the next `skaffold run`) and into the redirect URLs in `apps/config.yaml`.

### Startup order

Kubernetes has no `depends_on`, and ordering would only help at boot anyway. Instead every process starts without its dependencies and readiness keeps traffic away until they are up, so a cold start (`minikube start` after a stop, a node reboot) converges with no init waits and no CrashLoopBackOff:

| Dependency | Behaviour |
| --- | --- |
| core -> Redis | `listen` no longer waits for Redis: `RedisIoAdapter.connect()` builds the Socket.IO adapter on not-yet-connected ioredis clients and `main.ts` does not await it. ioredis queues commands and reconnects; the subscriber client has `maxRetriesPerRequest: null`, so the adapter's initial `PSUBSCRIBE` waits through any outage instead of failing after ~20 retries (a failed subscribe is never re-sent and would silently break cross-pod emits). `/health/live` answers at once, `/health/ready` is 503 until Redis answers |
| core -> Postgres | `PrismaService.$connect()` with the pg adapter does not open a connection, so a missing database never stops the process; queries fail and `/health/ready` reports `database: down` until it is back |
| core migrate -> Postgres | The `migrate` init container fails with P1001 while Postgres starts and the kubelet retries it (10s, 20s, 40s ...); on a cold start that is under a minute. No wait loop |
| game-svc -> Redis | Starts serving immediately, gRPC health `NOT_SERVING` until Redis answers |
| Redis readiness | `redis-cli ping \| grep -qx PONG`: `redis-cli` exits 0 even for `-LOADING` or a wrong password, so the old probe published the endpoint before the AOF was loaded |
| `skaffold run` -> platform | `before` hook `preflight.sh` lists what is missing (Gateway API, Gateway, Redis, Secrets) and fails fast instead of a 300s status-check timeout; it waits for nothing |
| Kibana/Headlamp routes -> Gateway | Gateway is in the `gateway` release, not in skaffold |
| `strimzi` -> `monitoring` namespace | `needs: bootstrap` |

Not coupled on purpose:

- core does not wait for game-svc. Its REST routes work without game-svc, and an init wait would turn a game-svc outage into a core outage. gRPC calls before game-svc is Ready fail fast with `UNAVAILABLE` (one retry); grpc-js re-resolves the headless DNS with backoff (1s growing to 120s max) after a failed resolution, so after a long game-svc outage the first successful call can lag. Alternatives: lower `grpc.max_reconnect_backoff_ms` / `grpc.dns_min_time_between_resolutions_ms` in `CLIENT_CHANNEL_OPTIONS`, or xDS / a mesh that pushes endpoints instead of polling DNS.
- `/health/ready` on core includes Redis and Postgres, so a Redis outage takes every core pod out of the Service at once (REST that does not need Redis goes 503 too). That is a deliberate fail-closed choice; the alternative is readiness on the process only plus per-request degradation.
- Collectors (`otel-agent`, `otel-cluster`, `otel-gateway`) start before Kafka/Elasticsearch on a cold node; the Kafka client (franz-go) and the Elasticsearch exporter connect lazily and retry from the persistent queue, so they never crash-loop.
- Single-replica operators (Strimzi, cert-manager) exit when they miss a lease renewal under load (a big image build in the same Docker VM starves the API server); they restart cleanly. Disabling leader election for 1 replica (`leaderElection.enable: false` on Strimzi) would remove those restarts.

Teardown, from least to most destructive:

```bash
skaffold delete                                                       # services; namespace, secrets, Postgres, Redis volume kept
kubectl -n chess delete cluster.postgresql.cnpg.io --all && kubectl -n chess delete pvc --all   # data: users and games are lost
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl destroy           # every platform release, reverse dependency order
kubectl get crd -o name | grep -E '(cnpg\.io|gateway\.envoyproxy\.io|gateway\.networking\.k8s\.io|gateway\.networking\.x-k8s\.io|cert-manager\.io|elastic\.co|strimzi\.io)$' | xargs kubectl delete
kubectl delete ns monitoring cert-manager cnpg-system envoy-gateway-system elastic-system strimzi-system chess
docker image ls --format '{{.Repository}}:{{.Tag}}' | grep -E '^chess-(backend(-migrate)?|frontend):' | xargs docker image rm
```

Gateway proxy Service: `kubectl -n envoy-gateway-system get svc chess-gateway` (name fixed by `EnvoyProxy chess`, instead of the hashed `envoy-chess-chess-<hash>`).

The root `skaffold.yaml` builds `chess-backend`, `chess-backend-migrate` and `chess-frontend` with the repo root as context, renders `apps/` with kustomize, rewrites every image to the built tag and applies with `kubectl`. The tag is `<short sha>-<input digest>`: the digest covers the build context and Dockerfile, so an unchanged image keeps its tag (no rollout, cache hit) and every local edit gets a new tag (a dirty tree no longer reuses one tag). On minikube skaffold builds straight into the node's Docker daemon (local cluster detection), so there is no push or load step. a `before` deploy hook runs `preflight.sh` (platform and Secrets present, fails fast otherwise), `portForward` forwards `envoy-gateway-system/chess-gateway:80` to `127.0.0.1:18080` in `skaffold dev` and `skaffold run --port-forward=user`, and `statusCheck` waits up to 300s for the Deployments and the StatefulSet and prints failing pods' events. Skaffold also skips the build of an artifact whose digest is already in its local cache.

For CI and production, use `skaffold build --file-output build.json` (with `--default-repo <registry>` and push) and `skaffold render --build-artifacts build.json --output manifests.yaml`, and let a GitOps controller apply the rendered manifests; `skaffold deploy` from CI needs cluster-admin credentials and has no drift detection.

### Images

All images build from the **repo root** as context, because the apps depend on workspace packages (`@chess/contract`, `@chess/ui`). Each Dockerfile runs `turbo prune <app> --docker`, installs from the pruned `json/` + `pnpm-lock.yaml` with pnpm (corepack, version from `packageManager`), then builds with `pnpm turbo run build --filter=<app>`. `pnpm-workspace.yaml` is part of the pruned output, so its `allowBuilds` list (bcrypt, prisma engines, ...) applies inside Docker too. The root `.dockerignore` keeps `node_modules`, build output, `.env` files and `deploy/` out of the context.

| Image                   | Dockerfile                                      | Contents                                                                                              |
| ----------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `chess-backend`         | `apps/backend/Dockerfile.prod` target `runtime` | `pnpm deploy --prod` output + `dist` + generated Prisma client; runs core, game-svc overrides `args` |
| `chess-backend-migrate` | `apps/backend/Dockerfile.prod` target `migrate` | Full workspace install; runs `prisma migrate deploy` (init container of `core`)                       |
| `chess-frontend`        | `apps/frontend/Dockerfile`                      | Next.js standalone output; `node apps/frontend/server.js` on port 3000 as user `node`                 |

```bash
docker build -f apps/backend/Dockerfile.prod --target runtime -t <registry>/chess-backend:<tag> .
docker build -f apps/backend/Dockerfile.prod --target migrate -t <registry>/chess-backend-migrate:<tag> .
docker build -f apps/frontend/Dockerfile \
  --build-arg NEXT_PUBLIC_API_HOST=https://api.example.com \
  --build-arg NEXT_PUBLIC_WS_HOST=https://api.example.com \
  --build-arg NEXT_PUBLIC_HOST=https://play.example.com \
  -t <registry>/chess-frontend:<tag> .
docker push <registry>/chess-backend:<tag>
docker push <registry>/chess-backend-migrate:<tag>
docker push <registry>/chess-frontend:<tag>

helm upgrade --install bootstrap deploy/k8s/platform/charts/bootstrap -n kube-system -f my-secrets.yaml   # or create the same Secrets yourself / with External Secrets Operator

cd deploy/k8s/apps
kustomize edit set image chess-backend=<registry>/chess-backend:<tag> chess-backend-migrate=<registry>/chess-backend-migrate:<tag> chess-frontend=<registry>/chess-frontend:<tag>
kubectl apply -k .
```

For a real domain also change the `frontend` HTTPRoute hostname in `apps/frontend.yaml` (or a kustomize patch) to the host baked into `NEXT_PUBLIC_HOST`.

### Frontend build-time variables

Next.js inlines every `NEXT_PUBLIC_*` variable into the JavaScript bundle during `next build`; setting them on the running container does nothing. They are therefore Docker build args (`ARG` -> `ENV` before the build), and the build fails if any is missing:

| Build arg              | Meaning                                  | `skaffold.yaml` value    |
| ---------------------- | ---------------------------------------- | ------------------------ |
| `NEXT_PUBLIC_API_HOST` | Base URL of core for REST                | `http://$CHESS_API_HOST:$CHESS_PUBLIC_PORT` |
| `NEXT_PUBLIC_WS_HOST`  | Base URL of core for Socket.IO (`/game`) | `http://$CHESS_API_HOST:$CHESS_PUBLIC_PORT` |
| `NEXT_PUBLIC_HOST`     | Public URL of the frontend itself        | `http://$CHESS_WEB_HOST:$CHESS_PUBLIC_PORT` |

`CHESS_WEB_HOST` defaults to `chess.localhost`, `CHESS_API_HOST` to `api.chess.localhost`, `CHESS_PUBLIC_PORT` to `18080` (the local forward; `80` with `minikube tunnel`, `443` behind TLS) and `CHESS_PUBLIC_SCHEME` to `http`. `skaffold.yaml` reads them as build-arg templates; when `CHESS_WEB_HOST` is set, an `after` deploy hook patches the `frontend` HTTPRoute hostname to the same value, so the bundle and the route cannot drift (for a permanent domain prefer a kustomize overlay over the patch). One image is bound to one set of hosts: a different domain means a rebuild, and `skaffold deploy -a` reuses whatever hosts that build was made with.

The backend side of the same URLs is plain config in `apps/config.yaml` (`chess-config`): `GOOGLE_REDIRECT_URL`, `STRIPE_CHECKOUT_SESSION_SUCCESS_URL`, `STRIPE_CHECKOUT_SESSION_CANCEL_URL`, set for `http://chess.localhost:18080`. Another host or port needs those three edited too (a kustomize overlay for a permanent domain).

### Routing

Both routes attach to the `chess` Gateway:

- `HTTPRoute frontend` (`apps/frontend.yaml`), hostname `chess.localhost`: every path goes to the `frontend` Service.
- `HTTPRoute core` (`apps/gateway.yaml`), no hostname: catch-all for every other host, including `api.chess.localhost`, the bare gateway address and `localhost`. `/socket.io` without a request timeout, the rest with 30s. Unchanged from before the frontend existed.

Routing is by host, not by path, because the paths collide: the frontend has a page at `/user` and core has `GET /user`, `/user/games` and `/user/payment/history`; core also serves `/auth/*` and `/payments/*` with no common prefix. A more specific hostname wins over the hostless route (the same way `kibana.localhost` and `headlamp.localhost` already work), so the frontend host never reaches core and vice versa. Browsers resolve `*.localhost` to `127.0.0.1`, where the skaffold/`forward.sh` port-forward (or `minikube tunnel`) listens. Core allows any CORS origin when `ENV=prod`, and sockets use the `websocket` transport, so the cross-origin API host needs nothing else.

core calls game-svc over gRPC at `GAME_SVC_GRPC_TARGET` (`dns:///game-svc-grpc:50051` in `apps/config.yaml`). The Service is headless on purpose: gRPC keeps one long-lived HTTP/2 connection, so a `ClusterIP` Service would pin each core pod to a single game-svc pod. With the headless Service the client resolves every pod IP and balances calls with `round_robin`, and retries a call once on `UNAVAILABLE`. game-svc drains in-flight calls on `SIGTERM` (`preStop` sleep, then a graceful gRPC shutdown), so a rolling update does not drop commands.

Redis is the only broker left: game-svc writes `game.ended` to the `{chess}:events` stream, core's `history` consumer group reads it, and game-svc pushes socket events through the Redis emitter.

Logs go to stdout as JSON; the `otel-agent` on the node tails them. Traces and metrics go over OTLP to `otel-agent.monitoring:4318`, whose Service has `internalTrafficPolicy: Local`, so a pod always reaches the agent on its own node. Sockets use the `websocket` transport only, so the `core` Service needs no session affinity.

The listener is plain HTTP; for TLS add an HTTPS listener to `platform/gateway/chess-gateway.yaml` with a `certificateRefs` secret (cert-manager can issue it) and a hostname. Every host goes through the one gateway forward (see [Local cluster](#local-cluster-minikube)); no per-service port-forward is needed.

## Web interfaces

| UI       | Open with                                                                                                                           | Use it for                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kibana   | http://kibana.localhost:18080 (via the gateway forward; fallback `kubectl -n monitoring port-forward svc/kibana-kb-http 5601`)        | Traces and service map (Observability → APM), logs (Discover, `logs-*`), metrics (`metrics-*`). Dashboards **Chess overview** and the rest of the Chess set, rules under Stack Management → Rules. User `elastic` |
| Headlamp | http://localhost:4466 (own forward in `skaffold dev` / `forward.sh`, `HEADLAMP_PORT` to change it), or http://headlamp.localhost:18080 via the gateway | Live pod state, restarts, events, container logs, shell into a pod                                                                                          |

Kibana `elastic` password:

```bash
kubectl -n monitoring get secret elasticsearch-es-elastic-user -o jsonpath='{.data.elastic}' | base64 -d
```

### Kibana dashboards

`apps/backend/observability/kibana/chess-dashboards.ndjson` holds five dashboards, split by audience and by the question they answer rather than one wall of panels. A links bar on each one jumps to the others and keeps the time range and filters; the **Service** control filters by `resource.attributes.service.name`.

| Dashboard                        | For                 | Default range              | Content                                                                                                                                    |
| -------------------------------- | ------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Chess overview** (`chess-backend`) | on-call landing page | 1h, refresh 30s            | Golden signals: open sockets, active games, clock leaders, dead events, command timeout share, move p99; moves, move latency, command errors, event lag, log levels, instances |
| **Chess game activity**          | product             | 24h, refresh 1m            | Active games and lobby, games created (with/without bet), games ended by reason, moves and rejected-move share, bet volume                 |
| **Chess game-svc and messaging** | backend             | 1h, refresh 30s            | gRPC round trip p95, calls and errors per method, consumer processing time and outcomes, stream lag, dead events, clock leaders           |
| **Chess runtime**                | backend / ops       | 1h, refresh 30s            | Event loop delay and utilization, heap, GC pauses, HTTP p95 and status codes, instances, process starts                                    |
| **Chess troubleshooting**        | investigation       | 15m, no auto-refresh       | Slowest and failing operations, slow root spans, error spans, error and warning logs (replaces the removed Tempo and Loki panels)        |

Why split: each audience reads a different time range, and every panel is an Elasticsearch query, so a product view refreshing every minute no longer drags along trace and log scans. The troubleshooting dashboard reads raw spans and log lines, the expensive part, so it does not auto-refresh. A later step is to give business and engineering their own Kibana Spaces so product viewers never see logs.

Game numbers come from telemetry: Kafka delivers at least once (duplicates after a crash), a gateway restart loses one interval per series, and metrics are kept 15 days. They show trends and whether betting works; money totals come from Postgres.

Query conventions: gauges use `TS ... LAST_OVER_TIME`, counters `SUM` of deltas per bucket (cast `::double`, because indices written before `cumulative_to_delta` hold the same field as `counter_double`), histograms `::tdigest`. Each query starts with `SET unmapped_fields = "nullify"` so a metric that has not been reported yet (no bets, no matched HTTP route) shows empty instead of failing the panel.

Kubernetes and Postgres metrics are collected (see [Cluster metrics](#cluster-metrics)) but no dashboard shows them yet; query them in Discover or ES|QL. **Chess runtime** shows "Instances reporting" and "Process starts" (a new `service.instance.id` means a restart).

To change the dashboard or a rule, edit it in Kibana, export it (Stack Management → Saved objects → Export, or `POST /api/saved_objects/_export`) and replace the NDJSON file. Keep the ids (`chess-backend`, `chess-game`, `chess-messaging`, `chess-runtime`, `chess-troubleshooting`, `chess-metrics-otel`, rule ids `chess-*`) so imports overwrite instead of duplicating.

Headlamp sign-in: `deploy/k8s/headlamp-token.sh` copies the token of ServiceAccount `kube-system/headlamp-admin` (bound to `cluster-admin` by the `headlamp` release) to the clipboard, or prints it when piped. The token comes from the Secret `headlamp-admin-token` (type `kubernetes.io/service-account-token`), so it never expires and survives restarts: convenient locally, wrong for a shared cluster, where you would use `kubectl create token headlamp-admin -n kube-system --duration=1h`, a narrower ClusterRole (`view`), or OIDC. Rotate it with `kubectl -n kube-system delete secret headlamp-admin-token` and a `helmfile -l name=headlamp apply`. The Headlamp pod's own ServiceAccount `headlamp` has no binding, so a shell in that pod does not get cluster-admin.

Dead events: `kubectl -n chess exec statefulset/redis -- redis-cli -a "$REDIS_PASSWORD" XRANGE '{chess}:events:dead' - +`.

## Alerts

Kibana rules (Stack Management → Rules, firing alerts under Observability → Alerts):

| Alert                     | Fires when                                                            | Severity |
| ------------------------- | --------------------------------------------------------------------- | -------- |
| `ChessClockLeaderMissing` | Not exactly one game-svc holds the clock lock for 1m                  | critical |
| `ChessCommandTimeouts`    | Over 1% of gRPC commands time out or find no game-svc for 5m          | critical |
| `ChessEventLag`           | A consumer group is over 100 events behind on `{chess}:events` for 5m | critical |
| `ChessDeadEvents`         | `{chess}:events:dead` is not empty for 5m                             | warning  |
| `ChessMoveLatencyHigh`    | p99 move latency over 500 ms for 10m                                  | warning  |

Domain rejections such as "Not your turn" count as outcome `error`, not `timeout`/`unavailable`, and never fire an alert.

### Kibana ES|QL rules

The alerts are Elasticsearch query rules in ES|QL mode (`apps/backend/observability/kibana/chess-alerts.rules.ndjson`, ids `chess-*`, tags `chess` + severity). Each runs every minute over a 2m (clock leader) or 5m window and fires when the query returns a row; `ChessEventLag` creates one alert per consumer group (`groupBy: row`). They were ported from the removed `PrometheusRule chess`: Prometheus `for:` maps to the rule's alert delay (consecutive matching runs): 1 for the clock leader, 10 for move latency, 5 for the rest. The clock-leader query `COALESCE`s a missing series to 0, which replaces `absent()`.

| PromQL (removed)                                                            | ES\|QL                                                                                                                             |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `sum(chess_game_clock_leader) != 1 or absent(...)`                          | `TS metrics-*.otel-* \| STATS leaders = SUM(LAST_OVER_TIME(...clock.leader)) \| EVAL leaders = COALESCE(leaders, 0) \| WHERE leaders != 1` |
| `histogram_quantile(0.99, ... chess_game_move_duration_seconds_bucket[5m])` | `EVAL h = metrics.chess.game.move.duration::tdigest \| STATS PERCENTILE(h, 99)`                                                     |
| `rate(..._count{outcome=~"timeout\|unavailable"}) / rate(..._count)`         | `STATS failed = COUNT(h) WHERE attributes.outcome IN ("timeout", "unavailable"), total = COUNT(h)`                                  |
| `max(chess_events_dead) > 0`, `max by (group) (chess_events_lag) > 100`     | `TS ... \| STATS MAX(LAST_OVER_TIME(...)) [BY group]`                                                                               |

Every action goes to two connectors: **Server log** (Kibana's own log, `docker logs kibana`) and **Index** (documents in `chess-alerts-history`: rule, alert id, severity, firing/recovered). **Kibana's free (Basic) license includes only the Index and Server log connectors**; Slack, email, PagerDuty, Opsgenie and Webhook need a paid license. With Alertmanager removed, nothing pages anyone: a firing alert is visible in Kibana and in `chess-alerts-history` only. Options: a paid license for Slack, email or webhook connectors; a small worker that tails `chess-alerts-history` and posts to chat; or a Prometheus with Alertmanager that scrapes only the alerting metrics.

Imported rules are disabled by Kibana; `import.sh` enables each one, which creates its API key as the importing user (`elastic` in k8s). Re-running the import overwrites the rules and resets their alert state, so an active alert fires again.

## Telemetry pipeline

```
pod stdout (JSON) ──> /var/log/pods ──┐
pod OTLP (traces, metrics) ───────────┴─> otel-agent (DaemonSet) ──> Kafka ──> otel-gateway (Deployment) ──> Elasticsearch ──> Kibana
```

- Logs never leave the app over the network: the app writes JSON lines (`level`, `message`, `context`, `trace_id`, `span_id`, `service.name`) to stdout and the agent parses them. A crashed pod's last lines are still on disk, and `kubectl logs` keeps working.
- Kafka decouples ingest from storage: an Elasticsearch outage or a slow bulk write builds consumer lag instead of pushing back on the apps. Logs and metrics are partitioned by resource (pod); traces are not keyed, so a Kafka message carries a whole agent batch (up to 1000 spans). Partitioning by trace ID would only matter for tail sampling in the gateway, and it turns every trace into its own message.
- The gateway commits an offset only after Elasticsearch accepted the batch (`message_marking.after`, `sending_queue.wait_for_result`): at-least-once, duplicates possible after a crash. The Kafka receiver hands records to the pipeline one at a time and waits for that result, so a gateway replica writes one Kafka message at a time. The exporter therefore flushes immediately (`min_size: 1`, `flush_timeout: 10ms`): batching across messages cannot happen here and would only add the flush timeout to every message. Throughput per replica is about one bulk round trip per message; scale with more partitions and replicas (at most one consumer per partition), larger agent batches, or by dropping `wait_for_result` (at-most-once on a crash). Previously (`min_size: 1000`, `flush_timeout: 1s`, traces keyed by trace ID) the gateway managed about one message per second, and under game load trace lag grew without bound while each replayed batch was re-indexed as duplicates.
- The agent keeps file offsets and its Kafka send queue on the node (`/var/lib/otelcol`), so a restart neither re-reads nor drops lines.
- Kafka retention is sized to the broker disk, not only to time: each topic keeps 24h or 320 MiB per partition (`retention.bytes`), whichever is smaller, in 64 MiB / 1h segments (`segment.bytes`, `segment.ms`; Kafka deletes whole closed segments, so a partition peaks at about retention plus one segment). 3 topics × 6 partitions × 384 MiB ≈ 6.75 GiB of the 10 Gi volume, leaving room for `__consumer_offsets`, KRaft metadata and the 5-minute retention check. With the old 1 GiB per partition a long Elasticsearch outage could fill the disk (18 GiB) before retention deleted anything, and a full broker rejects writes from every agent. The size cap also bounds outage tolerance: at 5 MB/s compressed ingest, 6.75 GiB lasts about 24 minutes, not 24h. For production, size the disk as ingest rate × outage window to survive × replication factor, and set `retention.bytes` from that per signal (spans dominate).
- Metrics go to Elasticsearch only. kube-prometheus-stack (Prometheus, Grafana, Alertmanager, node-exporter, kube-state-metrics), `PrometheusRule chess`, the Grafana dashboard and the Postgres `PodMonitor` were removed once the Kibana dashboards and rules covered the chess metrics (expand -> migrate -> contract). Clusters still carrying them: `helm -n monitoring uninstall kube-prometheus-stack tempo loki otel-collector` (volumes are kept). Node, pod and Postgres metrics now come from the collectors themselves, see [Cluster metrics](#cluster-metrics).
- The SDK exports cumulative metrics (the OTLP default), but the Elasticsearch exporter drops cumulative histograms. The gateway's `cumulative_to_delta` processor runs only in the Elasticsearch pipeline: each document holds the increase since the previous export, so `SUM` per time bucket is the counter increase and `COUNT`/`PERCENTILE` on a histogram cover just that bucket. The processor keeps state per series; Kafka partitions metrics by resource, so a pod's series always reach the same gateway replica. A consumer-group rebalance or gateway restart loses one interval per series (the first point after it only seeds the state), and series idle for `max_staleness` (10m) are forgotten. Alternative: delta temporality in the SDK (`OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE=delta`), which removes the processor and its per-series state; nothing downstream needs cumulative values any more.
- Histograms land as Elasticsearch `histogram` fields (bucket midpoints and counts). ES|QL cannot aggregate that type directly; queries cast it with `::tdigest` (`PERCENTILE`, and `COUNT` = number of observations). Precision is the app's bucket layout (`explicitBucketBoundaries`), as with `histogram_quantile`. A tail percentile over very few observations is `null`. Exponential histograms (`base2_exponential_bucket_histogram` in the SDK) would map to `exponential_histogram` natively, with better tail precision and no bucket layout to maintain; the `_bucket` PromQL that blocked this is gone with Prometheus.

Watch consumer lag: `kubectl -n monitoring exec telemetry-dual-0 -- bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --all-groups`.

## Cluster metrics

These replace node-exporter, cAdvisor, kube-state-metrics and the CloudNativePG `PodMonitor` that came with kube-prometheus-stack. They go through the same Kafka topics and gateway as the app telemetry.

| Source | Collector | Replaces | Examples |
| --- | --- | --- | --- |
| `kubeletstats` (every 30s, groups node, pod, container, volume) | `otel-agent`, each node scrapes its own kubelet | cAdvisor | `k8s.pod.cpu.usage`, `k8s.container.memory_limit_utilization`, `k8s.pod.network.io`, `k8s.volume.available` / `k8s.volume.capacity` per PVC |
| `hostmetrics` (every 30s, host root at `/hostfs`) | `otel-agent` | node-exporter | `system.cpu.utilization`, `system.memory.usage`, `system.filesystem.usage`, `system.disk.io` |
| `k8s_cluster` (every 30s) | `otel-cluster` | kube-state-metrics | `k8s.container.restarts`, `k8s.pod.phase`, `k8s.deployment.available` / `.desired`, `k8s.hpa.current_replicas`, node conditions |
| `k8s_events` | `otel-cluster` | Kubernetes events (were never stored) | log records with `service.name` `kubernetes-events`, severity from the event type, reason in `attributes.k8s.event.reason` |
| `prometheus/cnpg` (every 30s) | `otel-cluster` | `PodMonitor postgres` | `cnpg_collector_up`, `cnpg_backends_total`, `cnpg_pg_replication_lag`, `cnpg_pg_stat_database_*`; `service.name` `cnpg-postgres`, `k8s.pod.name` per instance |

Why two collectors: `kubeletstats` and `hostmetrics` read node-local endpoints, so they run in the DaemonSet and scale with nodes. `k8s_cluster`, `k8s_events` and the Postgres scrape read cluster-wide state from the API server; in the DaemonSet every node would report the same objects, so they run in a single-replica Deployment. That replica is a single point of failure for cluster state: while it restarts there is a gap, not a backlog. With `replicaCount` above 1 the chart adds the `k8s_leader_elector` extension so only one replica reports `k8s_cluster`; the events receiver and the Postgres scrape have no leader election and would duplicate.

- `insecure_skip_verify: true` on `kubeletstats`: Docker Desktop's kubelet serving certificate does not name the node IP. On a cluster with kubelet serving certificates signed by the cluster CA, remove it.
- Cost grows with nodes × pods × containers: 4 metric groups at 30s is roughly 30 series per container. At hundreds of nodes, drop the `container` group for `kube-system` with a `filter` processor, or raise the interval.
- `cumulative_to_delta` in the gateway turns the cumulative counters (`k8s.pod.cpu.time`, `k8s.pod.network.io`, Postgres counters) into deltas like the app metrics.

## Correlation

- Kibana APM trace → "Logs" tab shows log lines with the same `trace_id`.
- A log line in Discover with `trace_id` opens its trace in APM.
- `service.name` matches between logs and traces: pods carry the `resource.opentelemetry.io/service.name` annotation that `k8s_attributes` reads.

## Sending telemetry from a service

Log JSON to stdout (no log exporter in the app) and set on the pod:

```yaml
metadata:
  annotations:
    resource.opentelemetry.io/service.name: chess-core
spec:
  containers:
    - env:
        - name: OTEL_EXPORTER_OTLP_ENDPOINT
          value: http://otel-agent.monitoring:4318
        - name: OTEL_SERVICE_NAME
          value: chess-core
        - name: OTEL_SEMCONV_STABILITY_OPT_IN
          value: http
        - name: OTEL_RESOURCE_ATTRIBUTES
          value: service.namespace=chess,k8s.pod.name=$(POD_NAME)
```

The agent only tails `/var/log/pods/chess_*`; add a namespace to `config.receivers.file_log.include` in `platform/values/otel-agent.yaml` to collect it.

## Secrets and variables

No script and no plaintext file is needed: `helmfile apply` creates every Secret inside the cluster, and skaffold only references them.

| Secret / config | Keys | Created by |
| --- | --- | --- |
| `chess/chess-secrets` | `JWT_SECRET`, `STRIPE_KEY`, `STRIPE_SECRET`, `STRIPE_WEBHOOK_SECRET`, `SG_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_SECRET` (envFrom in core) | `bootstrap`: `JWT_SECRET` generated once; the rest from `app:` in `deploy/k8s/secrets.local.yaml`, empty when the file is missing |
| `chess/redis-credentials` | `password`, `uri` (`REDIS_URL` of core and game-svc; Redis `--requirepass`) | `bootstrap`, generated once |
| `chess/postgres-app` | `username`, `password`, `uri`, `host`, `dbname`, ... (`DATABASE_URL` of core and migrate) | CloudNativePG |
| `monitoring/otel-writer-user`, `otel-writer-role` | Elasticsearch file-realm user and role for `otel-gateway` | `bootstrap`, generated once |
| `monitoring/elasticsearch-es-elastic-user` | Kibana `elastic` password | ECK |
| `kube-system/headlamp-admin-token` | Headlamp token | Token controller |
| `chess/chess-config` | `ENV`, JWT lifetimes, `GAME_SVC_GRPC_TARGET`, OTel intervals, redirect URLs | `apps/config.yaml` |
| Pod env | `PORT`, `HEALTH_PORT`, `GRPC_PORT`, `OTEL_*`, `POD_NAME` | Deployments |

Third-party keys (only for payments, mail or Google sign-in):

```bash
cp deploy/k8s/secrets.local.example.yaml deploy/k8s/secrets.local.yaml   # gitignored; fill in
helmfile -f deploy/k8s/platform/helmfile.yaml.gotmpl -l name=bootstrap apply
kubectl -n chess rollout restart deploy/core                                # pods read Secrets only at start
```

Read a generated value: `kubectl -n chess get secret redis-credentials -o jsonpath='{.data.password}' | base64 -d`. Rotate one: delete the Secret and re-apply `bootstrap` (for Redis also `kubectl -n chess rollout restart statefulset/redis`, it keeps the password it started with).

The Secret names and keys are the contract with the apps. For production, `secrets.mode` in the chart is the switch: `generate` (default) renders the Secrets above; an `external` mode would render External Secrets Operator `ExternalSecret`s with the same names and keys instead, and nothing in `apps/` changes.

## Local development

There is no docker compose stack any more: the cluster is the only local environment, so dev and k8s cannot drift (one telemetry pipeline, one set of manifests, one secret source).

- `skaffold dev` from the repo root after `helmfile ... apply`: rebuilds only the images whose inputs changed and redeploys. A backend change rebuilds the production image (`turbo prune` + `pnpm install` layers stay cached), which is slower than `start:dev` with a mounted `src/`.
- Run a service on the host against the cluster: `kubectl -n chess port-forward svc/redis 6379` and `kubectl -n chess port-forward svc/postgres-rw 5432`, then `pnpm --filter backend start:dev` with `DATABASE_URL` / `REDIS_URL` pointing at `localhost` and the URLs from `kubectl -n chess get secret postgres-app -o jsonpath='{.data.uri}' | base64 -d` and `redis-credentials` (replace the host with `localhost`). OTLP: `kubectl -n monitoring port-forward svc/otel-agent 4318` (logs stay on your terminal, use `LOG_FORMAT=pretty`).
- Integration tests still use `apps/backend/test/docker-compose-db.yml` (throwaway Postgres for `test:integration:local`); CI uses service containers.
- The full stack requests about 8 GiB; start minikube with at least `--memory 11g` (Docker Desktop needs that much plus its own overhead).
