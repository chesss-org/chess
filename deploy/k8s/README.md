# Kubernetes platform

`platform/install.sh` installs everything the chess services need, except the services themselves:

| Component                         | Namespace              | What it is for                                                                                                                |
| --------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `otel-agent` (OTel Collector)     | `monitoring`           | DaemonSet. Tails pod stdout from `/var/log/pods`, receives OTLP traces/metrics from pods on its node, collects node and container metrics (`kubeletstats`, `hostmetrics`), adds k8s metadata, produces to Kafka |
| `otel-cluster` (OTel Collector)   | `monitoring`           | Deployment, 1 replica. Cluster-wide state (`k8s_cluster`), Kubernetes events (`k8s_events`) and the CloudNativePG metrics port (`prometheus/cnpg`), produces to Kafka |
| Strimzi + `Kafka telemetry`       | `strimzi-system`, `monitoring` | KRaft Kafka (1 node locally). Topics `otlp_logs`, `otlp_spans`, `otlp_metrics`, 6 partitions, 24h or 320 MiB per partition retention. Buffer between agents and storage |
| `otel-gateway` (EDOT Collector)   | `monitoring`           | Deployment, 2 replicas. Consumes Kafka (one consumer group per signal), runs `elasticapm`, writes to Elasticsearch |
| ECK + `Elasticsearch`, `Kibana`   | `elastic-system`, `monitoring` | Storage and UI for logs, traces and metrics (APM, Discover, dashboards). ILM: logs 7d, traces 3d, metrics 15d                    |
| Headlamp                          | `kube-system`          | Web UI for pods, deployments, events, logs and exec                                                                           |
| cert-manager                      | `cert-manager`         | TLS certificates for the gateway (no longer needed by any operator; kept for HTTPS listeners)                                 |
| CloudNativePG + `Cluster`         | `cnpg-system`, `chess` | 3-instance Postgres with automatic failover; writes the `postgres-app` secret the apps read `DATABASE_URL` from               |
| Envoy Gateway + `GatewayClass eg` | `envoy-gateway-system` | Gateway API implementation that exposes `core` (REST and WebSockets) and the frontend outside the cluster                    |
| Kibana saved objects              | `monitoring`           | 5 **Chess** dashboards and the same 5 alerts as ES\|QL rules, imported from `apps/backend/observability/kibana/`              |

Requires `kubectl`, `helm` and a cluster with a default StorageClass. For local work, `kind` or `k3d` is enough.

Everything here lives at the repo root (`deploy/`), not inside an app, and every command below runs from the repo root. `deploy/k8s/secrets.env` (gitignored) holds the local secrets; `up.sh` and `platform/install.sh` generate it on first run.

```bash
./deploy/k8s/platform/install.sh
```

## Chess services

`apps/` deploys the backend and the frontend into the `chess` namespace:

| Workload   | Kind                                      | Replicas | Notes                                                                                                                 |
| ---------- | ----------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| `redis`    | StatefulSet                               | 1        | AOF every second, `noeviction`, 5 Gi volume. Holds live games, read models and `{chess}:events`; must not lose writes |
| `core`     | Deployment + Service + HPA + PDB          | 2–6      | REST + Socket.IO on port 9200. Init container runs `prisma migrate deploy`                                            |
| `game-svc` | Deployment + headless Service + HPA + PDB | 2–6      | gRPC commands on port 50051 (`game-svc-grpc`, `clusterIP: None`); HTTP health on 9300; gRPC readiness probe           |
| `frontend` | Deployment + Service + HTTPRoute          | 1        | Next.js standalone server on port 3000 (Service port 80). Probes on `/`. Served on host `chess.localhost`             |
| `chess`    | Gateway + HTTPRoute `core`                | –        | HTTP on port 80. `/socket.io` has no request timeout so WebSockets stay open; other routes time out at 30s            |

`DATABASE_URL` comes from the `postgres-app` secret that CloudNativePG creates (key `uri`). To use a managed database instead, create a secret named `postgres-app` with a `uri` key and skip `kubectl apply -k postgres`.

### Local cluster (Docker Desktop)

```bash
./deploy/k8s/up.sh                   # platform + images + services
./deploy/k8s/up.sh --skip-platform   # redeploy after a code change
./deploy/k8s/down.sh                 # remove services, keep data; --data / --platform / --images go further
```

`up.sh` builds `chess-backend:<tag>`, `chess-backend-migrate:<tag>` and `chess-frontend:<tag>` (tag = short commit SHA, plus a timestamp when the tree is dirty), pins them in the rendered manifests and applies them. Docker Desktop's Kubernetes uses the local image store, so there is no push or load step.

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

cp deploy/k8s/apps/secret.example.yaml /tmp/chess-secrets.yaml   # fill in, never commit
kubectl apply -f /tmp/chess-secrets.yaml

cd deploy/k8s/apps
kustomize edit set image chess-backend=<registry>/chess-backend:<tag> chess-backend-migrate=<registry>/chess-backend-migrate:<tag> chess-frontend=<registry>/chess-frontend:<tag>
kubectl apply -k .
```

For a real domain also change the `frontend` HTTPRoute hostname in `apps/frontend.yaml` (or a kustomize patch) to the host baked into `NEXT_PUBLIC_HOST`.

### Frontend build-time variables

Next.js inlines every `NEXT_PUBLIC_*` variable into the JavaScript bundle during `next build`; setting them on the running container does nothing. They are therefore Docker build args (`ARG` -> `ENV` before the build), and the build fails if any is missing:

| Build arg              | Meaning                                  | `up.sh` value            |
| ---------------------- | ---------------------------------------- | ------------------------ |
| `NEXT_PUBLIC_API_HOST` | Base URL of core for REST                | `http://$CHESS_API_HOST` |
| `NEXT_PUBLIC_WS_HOST`  | Base URL of core for Socket.IO (`/game`) | `http://$CHESS_API_HOST` |
| `NEXT_PUBLIC_HOST`     | Public URL of the frontend itself        | `http://$CHESS_WEB_HOST` |

`CHESS_WEB_HOST` defaults to `chess.localhost`, `CHESS_API_HOST` to `api.chess.localhost` (`CHESS_PUBLIC_SCHEME` to `http`). `up.sh` uses the same `CHESS_WEB_HOST` for the build arg and for the `frontend` HTTPRoute hostname, so the bundle and the route cannot drift. One image is bound to one set of hosts: a different domain means a rebuild, and `--skip-build` reuses the hosts recorded with the last build. The backend side of the same URLs lives in `chess-secrets` (`STRIPE_CHECKOUT_SESSION_SUCCESS_URL`, `STRIPE_CHECKOUT_SESSION_CANCEL_URL`, `GOOGLE_REDIRECT_URL`) and must point at the frontend host.

### Routing

Both routes attach to the `chess` Gateway:

- `HTTPRoute frontend` (`apps/frontend.yaml`), hostname `chess.localhost`: every path goes to the `frontend` Service.
- `HTTPRoute core` (`apps/gateway.yaml`), no hostname: catch-all for every other host, including `api.chess.localhost`, the bare gateway address and `localhost`. `/socket.io` without a request timeout, the rest with 30s. Unchanged from before the frontend existed.

Routing is by host, not by path, because the paths collide: the frontend has a page at `/user` and core has `GET /user`, `/user/games` and `/user/payment/history`; core also serves `/auth/*` and `/payments/*` with no common prefix. A more specific hostname wins over the hostless route (the same way `kibana.localhost` and `headlamp.localhost` already work), so the frontend host never reaches core and vice versa. Browsers resolve `*.localhost` to `127.0.0.1`, which on Docker Desktop is the gateway's LoadBalancer address. Core allows any CORS origin when `ENV=prod`, and sockets use the `websocket` transport, so the cross-origin API host needs nothing else.

core calls game-svc over gRPC at `GAME_SVC_GRPC_TARGET` (`dns:///game-svc-grpc:50051` in `apps/config.yaml`). The Service is headless on purpose: gRPC keeps one long-lived HTTP/2 connection, so a `ClusterIP` Service would pin each core pod to a single game-svc pod. With the headless Service the client resolves every pod IP and balances calls with `round_robin`, and retries a call once on `UNAVAILABLE`. game-svc drains in-flight calls on `SIGTERM` (`preStop` sleep, then a graceful gRPC shutdown), so a rolling update does not drop commands.

Redis is the only broker left: game-svc writes `game.ended` to the `{chess}:events` stream, core's `history` consumer group reads it, and game-svc pushes socket events through the Redis emitter.

Logs go to stdout as JSON; the `otel-agent` on the node tails them. Traces and metrics go over OTLP to `otel-agent.monitoring:4318`, whose Service has `internalTrafficPolicy: Local`, so a pod always reaches the agent on its own node. Sockets use the `websocket` transport only, so the `core` Service needs no session affinity.

Find the gateway address with `kubectl -n chess get gateway chess -o jsonpath='{.status.addresses[0].value}'`. The listener is plain HTTP; for TLS add an HTTPS listener with a `certificateRefs` secret (cert-manager can issue it) and a hostname. Without a load balancer (kind, k3d), use `kubectl -n chess port-forward svc/core 9200:80` and `kubectl -n chess port-forward svc/frontend 3000:80` (the bundle still calls `NEXT_PUBLIC_API_HOST`, so build the frontend with `CHESS_API_HOST=localhost:9200` for that setup).

## Web interfaces

| UI       | Open with                                                                                                                           | Use it for                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kibana   | http://kibana.localhost (via the gateway; fallback `kubectl -n monitoring port-forward svc/kibana-kb-http 5601`)                    | Traces and service map (Observability → APM), logs (Discover, `logs-*`), metrics (`metrics-*`). Dashboards **Chess overview** and the rest of the Chess set, rules under Stack Management → Rules. User `elastic` |
| Headlamp | http://headlamp.localhost (via the gateway; fallback `kubectl -n kube-system port-forward svc/headlamp 4466:80`)                    | Live pod state, restarts, events, container logs, shell into a pod                                                                                          |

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

Headlamp has no RBAC binding of its own. Sign in with a token that carries your own permissions, for example `kubectl create token <your-service-account> -n <namespace>`, or run the Headlamp desktop app against your kubeconfig.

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
- Metrics go to Elasticsearch only. kube-prometheus-stack (Prometheus, Grafana, Alertmanager, node-exporter, kube-state-metrics), `PrometheusRule chess`, the Grafana dashboard and the Postgres `PodMonitor` were removed once the Kibana dashboards and rules covered the chess metrics (expand -> migrate -> contract). `install.sh` uninstalls them from an existing cluster and keeps their volumes. Node, pod and Postgres metrics now come from the collectors themselves, see [Cluster metrics](#cluster-metrics).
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

## Local development without Kubernetes

`docker compose -f apps/backend/docker.compose.yml up` starts core, game-svc (gRPC on `game-svc:50051`), Postgres, Redis and the same telemetry pipeline as the cluster: `otel-agent` (tails `/var/lib/docker/containers/*/*-json.log` of containers that use the `x-otel-logging` driver options, plus OTLP), Kafka (KRaft, topics created by `kafka-init`), `otel-gateway` (EDOT), Elasticsearch and Kibana with security on, as in the cluster (HTTP without TLS). `es-init` applies the ILM retention policies from `apps/backend/observability/elastic/setup.sh`, sets the `kibana_system` password and creates the `otel-writer` user (role `otel_writer`: `create_doc` and `auto_configure` on `logs-*`, `metrics-*`, `traces-*`, the same role the cluster gets from `secrets-lib.sh`), which the gateway writes with. `kibana-init` waits for Kibana, imports the dashboard and rules from `apps/backend/observability/kibana/` (`POST /api/saved_objects/_import?overwrite=true`) and enables the rules; `install.sh` runs the same `import.sh` through a port-forward.

The compose services build `apps/backend/Dockerfile` (dev image, `start:dev` with `src/` mounted) with the repo root as context. Run the frontend with `pnpm --filter frontend dev`.

- Kibana: http://localhost:5601, user `elastic`, password `chess-elastic-local`
- Elasticsearch: http://localhost:9201, same user (`curl -u elastic:chess-elastic-local localhost:9201`)
- Passwords are local defaults in `docker.compose.yml`; override them with `ELASTIC_PASSWORD`, `KIBANA_SYSTEM_PASSWORD` and `OTEL_WRITER_PASSWORD` in the shell or in `apps/backend/.env`. Elasticsearch only uses `ELASTIC_PASSWORD` on a fresh data volume; to change it later, use `POST /_security/user/elastic/_password`.
- Without security, Kibana's Elasticsearch → Home page crashes (it creates API keys and reads user profiles), and rules run without API keys, unlike the cluster.
- OTLP: `http://localhost:4318` (for `pnpm --filter backend start:dev` outside Docker; its logs stay on your terminal, use `LOG_FORMAT=pretty`)
- The whole stack needs about 8 GB of Docker Desktop memory on top of the apps; give Docker Desktop at least 12 GB.
