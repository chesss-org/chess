# Kubernetes platform and environments

Two layers, both synced by Argo CD from Git:

- **Platform** (`platform/argocd/`, one Argo CD `Application` per tool, follows `main`): operators, telemetry, the shared Gateway, External Secrets and Argo CD itself. One per cluster.
- **Environments** (`base/`, `components/`, `overlays/<env>/`): the chess services and their data stores, one namespace per environment. `chess-dev` follows the `dev` branch, `chess-stage` follows `main`.

A cluster is bootstrapped by hand (see [Bootstrap](#bootstrap)): `helm install` Argo CD, create its repository credential, `kubectl apply -f deploy/k8s/platform/root.yaml`. Argo CD installs everything else and keeps it equal to Git, like a migration runner that also undoes hand edits.

| Component                         | Namespace              | What it is for                                                                                                                |
| --------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Argo CD                           | `argocd`               | GitOps controller. `Application platform` installs one `Application` per platform tool from `platform/argocd/`; `ApplicationSet chess` renders one `Application` per environment from `overlays/<env>`. Auto-sync, prune, self-heal everywhere |
| External Secrets Operator         | `external-secrets`     | Creates each environment's Secrets: random passwords from `Password` generators, third-party keys and the GHCR pull token read from GCP Secret Manager through `ClusterSecretStore gcp` |
| `otel-agent` (OTel Collector)     | `monitoring`           | DaemonSet. Tails pod stdout from `/var/log/pods`, receives OTLP traces/metrics from pods on its node, collects node and container metrics (`kubeletstats`, `hostmetrics`), adds k8s metadata, produces to Kafka |
| `otel-cluster` (OTel Collector)   | `monitoring`           | Deployment, 1 replica. Cluster-wide state (`k8s_cluster`), Kubernetes events (`k8s_events`) and the CloudNativePG metrics port of every env (`prometheus/cnpg`), produces to Kafka |
| Strimzi + `Kafka telemetry`       | `strimzi-system`, `monitoring` | KRaft Kafka (1 node locally). Topics `otlp_logs`, `otlp_spans`, `otlp_metrics`, 6 partitions, 24h or 320 MiB per partition retention. Buffer between agents and storage |
| `otel-gateway` (EDOT Collector)   | `monitoring`           | Deployment, 2 replicas. Consumes Kafka (one consumer group per signal), runs `elasticapm`, writes to Elasticsearch |
| ECK + `Elasticsearch`, `Kibana`   | `elastic-system`, `monitoring` | Storage and UI for logs, traces and metrics (APM, Discover, dashboards). ILM: logs 7d, traces 3d, metrics 15d                    |
| Headlamp                          | `kube-system`          | Web UI for pods, deployments, events, logs and exec                                                                           |
| cert-manager                      | `cert-manager`         | TLS certificates for the gateway (no longer needed by any operator; kept for HTTPS listeners)                                 |
| CloudNativePG                     | `cnpg-system`          | Operator for the `Cluster postgres` in every env; each generates its own `postgres-app` secret (`uri`) the apps read `DATABASE_URL` from |
| Envoy Gateway + `GatewayClass eg` | `envoy-gateway-system` | Gateway API implementation; one `Gateway chess` serves every env (by hostname) and the platform UIs                         |
| Kibana saved objects              | `monitoring`           | 5 **Chess** dashboards and the same 5 alerts as ES\|QL rules, imported from `platform/charts/telemetry-init/files/`           |

Requires `kubectl`, `helm`, `kustomize`, `gcloud` and `terraform` (`deploy/terraform/gcp`), and a cluster with a default StorageClass. The secret store needs GKE Workload Identity; nothing else is GKE-specific. `minikube tunnel` and the Gateway health override below only matter on minikube.

Everything here lives at the repo root (`deploy/`), not inside an app, and every command below runs from the repo root. Passwords are generated inside the cluster (ESO generators, CloudNativePG). Third-party keys, the GHCR pull token and the Argo CD deploy key live in GCP Secret Manager; no secret file exists locally (see [Secrets and variables](#secrets-and-variables)).

```bash
kubectl --context minikube -n argocd get applications -w            # watch the waves: SYNC and HEALTH per tool and env
```

### Bootstrap

Argo CD cannot do three things itself: exist before it installs anything, read this private repository without a deploy key, and know that `platform/argocd/` is its source. Once per cluster (`gcloud` set to the cluster's project):

```bash
terraform -chdir=deploy/terraform/gcp apply                          # cluster, empty Secret Manager secrets, IAM for External Secrets
gcloud container clusters get-credentials chess-dev --zone europe-west4-a   # exact command: terraform output kubeconfig_command
gcloud secrets versions add chess-third-party --data-file=<json>     # {"STRIPE_KEY":"","STRIPE_SECRET":"","STRIPE_WEBHOOK_SECRET":"","SG_API_KEY":"","GOOGLE_CLIENT_ID":"","GOOGLE_SECRET":""}
gcloud secrets versions add ghcr-pull --data-file=<json>             # {"username":"<github user>","token":"<classic token, read:packages>"}
gcloud secrets versions add argocd-repo-key --data-file=$HOME/.ssh/argocd-chess
helm repo add argo https://argoproj.github.io/argo-helm
helm install argo-cd argo/argo-cd -n argocd --create-namespace --version 10.11.6 -f deploy/k8s/platform/values/argo-cd.yaml --wait
gcloud secrets versions access latest --secret argocd-repo-key | kubectl -n argocd create secret generic chess-repo --from-literal=type=git --from-literal=url=git@github.com:danyla1203/chess.git --from-file=sshPrivateKey=/dev/stdin
kubectl -n argocd label secret chess-repo argocd.argoproj.io/secret-type=repository
kubectl apply -f deploy/k8s/platform/root.yaml                       # root Application platform: syncs platform/argocd/ from main
```

| Step | Notes |
| --- | --- |
| `helm install argo-cd` | First install only. Release name, namespace, values file and `--version` must equal `platform/argocd/argo-cd.yaml` (`targetRevision`): `Application argo-cd` adopts the release and upgrades Argo CD from then on, so a different version here is changed right after the first sync |
| `argocd/chess-repo` | The only Secret created by hand; nothing in Git recreates it. It cannot come from an `ExternalSecret`: Argo CD needs it to clone the repository that installs External Secrets |
| `platform/root.yaml` | Applied once. Afterwards change it in Git and apply again; it is not part of what it syncs |

Without Secret Manager values the platform still installs; the two `ExternalSecret`s that read them stay in `SecretSyncedError` and `core` waits for `chess-third-party`.

### Platform applications

`Application platform` (app of apps) applies every file in `platform/argocd/`; each child `Application` installs one tool. Sync waves order the first install: the root creates a wave only after the previous one is Healthy.

| Wave | Object | Source | Notes |
| --- | --- | --- | --- |
| -10 | `AppProject platform`, Secret `envoyproxy-oci` | – | The project every platform app uses: any repo, any namespace, cluster-scoped kinds allowed. `envoyproxy-oci` declares the OCI Helm repo `docker.io/envoyproxy` (no credentials) |
| -5 | `Namespace monitoring` | – | Strimzi creates RoleBindings there before `telemetry` exists. `Prune=false` |
| -3 | `cert-manager`, `elastic-operator`, `strimzi`, `cnpg`, `envoy-gateway` (release `eg`), `external-secrets` | upstream charts, version in each file | Operators and their CRDs |
| -2 | `gateway`, `secret-store` | `platform/gateway`, `platform/secret-store` | `GatewayClass eg`, `Gateway chess` + `EnvoyProxy chess` (fixed proxy Service name `chess-gateway`), accepts routes only from `chess-dev`, `chess-stage`, `monitoring`, `kube-system`, `argocd`. `ClusterSecretStore gcp`: GCP Secret Manager provider with no `auth`, so it reads as the controller's own ServiceAccount `external-secrets/external-secrets`, which Terraform grants `secretAccessor` on two secrets through Workload Identity Federation for GKE (no Google service account, no key); usable only from `chess-dev` and `chess-stage` (`conditions`) |
| -1 | `telemetry` | `platform/telemetry` (kustomize) | Kafka, Elasticsearch, Kibana, and the `otel-writer` file-realm user (`Password` generator + `ExternalSecret`, created once) and role. Kafka, its node pool and Elasticsearch carry `Prune=false` |
| 0 | `telemetry-init` | `platform/charts/telemetry-init` | Hook Jobs `elastic-setup` (ILM, component templates, `chess-alerts-history`) then `kibana-import` (dashboards, rules, enable). Scripts and saved objects live in the chart's `files/` |
| 0 | `otel-agent`, `otel-cluster`, `metrics-server`, `headlamp` | upstream charts, values in `platform/values/` | Headlamp `extraManifests`: ServiceAccount `headlamp-admin`, ClusterRoleBinding `headlamp-admin` (`cluster-admin`); sign-in tokens are short-lived (`kubectl create token`) |
| 0 | `chess.yaml` | – | `AppProject chess` (this repo only, namespaces `chess-dev` and `chess-stage` only, the only cluster-scoped kind is `Namespace`) and `ApplicationSet chess` |
| 1 | `otel-gateway` | upstream chart | Starts after `telemetry-init` succeeded, so the first backing indices already carry the retention policy |
| 2 | `argo-cd` | `argo/argo-cd` | Argo CD manages itself, last so a broken self-upgrade blocks no other tool. No Dex, no notifications, plain HTTP behind the gateway (`server.insecure`), server-side diff, 60s reconcile, small requests |

Every child app syncs automatically with prune and self-heal, `CreateNamespace=true`, `ServerSideApply=true` (the ECK, Strimzi, Envoy Gateway and CNPG CRDs are bigger than the 256 KiB annotation client-side apply stores) and retries 5 times with backoff up to 3m. Each carries `resources-finalizer.argocd.argoproj.io`, so deleting its file deletes what the tool installed. The root, `argo-cd` and the `chess` objects have none: deleting them must not cascade.

Health checks the waves depend on (`configs.cm` in `platform/values/argo-cd.yaml`):

- `argoproj.io/Application`: Argo CD dropped the built-in Application health in 1.8, so without it the root does not wait between waves. This check also requires the child's last sync, hooks included, to have succeeded; that is what makes `otel-gateway` wait for `telemetry-init`. A failed sync reports Degraded.
- `gateway.networking.k8s.io/Gateway`: the built-in check stays Progressing until the Gateway has an address, which on minikube needs `minikube tunnel`, so wave -2 would never finish. The override reports Healthy once the Gateway is Accepted and only lacks an address. On a real host that hides a load balancer that never comes up.
- Kafka, Elasticsearch, ExternalSecret, ClusterSecretStore, CNPG `Cluster` and HTTPRoute checks are built into Argo CD.

Add a tool: copy a file in `platform/argocd/` (`cnpg.yaml` for a chart with inline values, `headlamp.yaml` for a chart plus a values file in `platform/values/`), set the chart, version, namespace and wave, and merge into `main`. Argo CD polls every 60s; Refresh in the UI is immediate. Remove a tool: delete its file; the finalizer deletes its resources. CRDs a chart keeps on uninstall and PVs with reclaim policy `Retain` stay behind. Pushes that touch only `deploy/k8s/platform/**` or Markdown skip CI.

- Platform changes reach the cluster only from `main`. One cluster runs both envs, so a platform change hits dev and stage at once; with a cluster per env, each cluster's root would follow its own branch.
- Helm hooks: Argo CD maps `post-install`/`post-upgrade` to PostSync and `hook-weight` to their order, and runs them on every sync of that app; the scripts only `PUT`, so reruns are safe. `telemetry-init` syncs only when its own chart changes: after wiping Elasticsearch, sync it by hand (UI → `telemetry-init` → Sync). Logs: `kubectl -n monitoring logs job/elastic-setup`, `job/kibana-import`.
- `SkipDryRunOnMissingResource=true` on `gateway`, `secret-store` and `telemetry`: their kinds come from operators.
- Webhook `caBundle` fields that cert-manager, ESO or CNPG fill in do not show as drift: server-side diff compares only fields Argo CD owns. Add `ignoreDifferences` to an app only if it stays OutOfSync.
- The Gateway lives in the platform, not in an env: every env and the platform UIs attach routes to it, so it must exist without them, and deleting an env must not tear down the proxy every UI goes through. Envs only own their `HTTPRoute` (Gateway API role split: cluster operator owns the Gateway, app teams own routes).
- Why explicit files and not an `ApplicationSet` over the folder: waves, sync options and values differ per tool, which an ApplicationSet only expresses through `templatePatch`. Alternatives: Flux `HelmRelease` with `dependsOn` (ordering across releases built in, a second GitOps tool), Argo CD with a helmfile plugin (few changes, a plugin sidecar to maintain), or keeping the platform on helmfile (it changes rarely; many teams install cluster add-ons outside GitOps).

## Environments

```
deploy/k8s/
├── base/                         what every env runs; production-sized requests
│   ├── kustomization.yaml        resources + configMapGenerator chess-config (name gets a content hash, so a config change rolls the pods)
│   ├── secrets.yaml              Password generators and ExternalSecrets             sync wave -2
│   ├── postgres.yaml, redis.yaml CloudNativePG Cluster, Redis StatefulSet           sync wave -1
│   ├── core.yaml, game-svc.yaml, frontend.yaml                                       sync wave 0
│   └── routes.yaml               HTTPRoute chess: /socket.io and /api -> core, / -> frontend
├── components/local-sizing/      kustomize Component: smaller requests and volumes so two envs fit one minikube
└── overlays/{dev,stage}/         namespace, hostname, redirect URLs, DEPLOYMENT_ENVIRONMENT, image tags
```

Overlays only say what differs; the component is the reusable "small cluster" delta that both local envs opt into and a production overlay would leave out. Alternatives: one Helm chart with a values file per env (more power, but templated YAML and harder diffs), or a full copy per env (no tooling, guaranteed drift).

| Workload   | Kind                                      | Replicas | Notes                                                                                                                 |
| ---------- | ----------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| `postgres` | CloudNativePG `Cluster`                   | 1        | Database and owner `chess`; generates `postgres-app` (`uri`). Deleting the `Cluster` deletes its PVCs                 |
| `redis`    | StatefulSet                               | 1        | AOF every second, `noeviction`. Holds live games, read models and `{chess}:events`; must not lose writes |
| `core`     | Deployment + Service + HPA + PDB          | 1        | REST + Socket.IO on port 9200. Init container runs `prisma migrate deploy`                                            |
| `game-svc` | Deployment + headless Service + HPA + PDB | 1        | gRPC commands on port 50051 (`game-svc-grpc`, `clusterIP: None`); HTTP health on 9300; gRPC readiness probe |
| `frontend` | Deployment + Service                      | 1        | Next.js standalone server on port 3000 (Service port 80). Probes on `/`                                               |
| `chess`    | HTTPRoute                                 | –        | Host `<env>.chess.localhost` on the platform Gateway, see [Routing](#routing)                                          |

Every pod pulls with `imagePullSecrets: ghcr-pull`, and `OTEL_RESOURCE_ATTRIBUTES` carries `deployment.environment.name` from `DEPLOYMENT_ENVIRONMENT`, so Kibana can tell the envs apart (and by `k8s.namespace.name`).

### Delivery flow

```
push to dev ─> CI: lint, typecheck, build, unit + integration tests
            ─> images:     all 4 images as ghcr.io/<owner>/chess-*:<commit sha>
            ─> deploy_dev: kustomize edit set image in overlays/dev, bot commit to dev   ─> Argo CD syncs chess-dev
            ─> stage_pr:   same tags in overlays/stage, PR promote/stage on main ─> merge ─> Argo CD syncs chess-stage
```

- It is all declaration in `.github/workflows/ci.yml`, no repo scripts: a fixed image matrix, `kustomize edit set image $IMAGES` (kustomize is preinstalled on GitHub runners; `IMAGES` is a workflow-level env), `stefanzweifel/git-auto-commit-action` for the dev commit and `peter-evans/create-pull-request` for the promotion PR.
- Every push to `dev` builds all four images, tagged with the commit SHA. Unchanged layers come from the GitHub Actions cache, but every dev deploy restarts every service. Alternatives: build only affected packages with `turbo run --affected` against the previous push (changes from a failed run are then skipped next time) or `dorny/paths-filter` (the dependency graph duplicated as path lists).
- Stage never builds: it runs the exact images dev ran (build once, promote). The frontend can do that because its bundle calls the same origin (see [Routing](#routing)); before, the hosts were baked in and every env needed its own frontend build.
- Promotion is one PR, `promote/stage`, that every dev deploy moves to its SHA; merging it is the approval. GitHub's own gate (environment required reviewers) is not available for private repositories outside Enterprise. A PR opened with `GITHUB_TOKEN` starts no workflows, so required status checks on `main` would block it (a GitHub App token fixes that). The stage steps skip until `main` has `overlays/stage`.
- Rollback: revert the deploy commit on `dev` or the promotion merge on `main`; one service alone goes back by setting its `newTag` to an older SHA. `argocd app rollback` also works but auto-sync undoes it on the next poll.
- Pushes made with `GITHUB_TOKEN` do not start workflows, so the bot commit does not loop. The deploy jobs need the tests to pass first, and `concurrency` cancels an older run on the same branch, so only the newest push deploys.
- Trade-offs: the bot commits to `dev`, so pull before you push. Envs follow branches (dev env = `dev`, stage = `main`), which matches the branch flow here but couples "where the code is" to "what runs"; the folder-only alternative keeps both overlays on `main` and moves tags only, usually with Argo CD Image Updater or Kargo doing the promotion.

One-time GitHub setup: Settings → Actions → General → Workflow permissions "Read and write" and "Allow GitHub Actions to create and approve pull requests" (the promotion PR). The packages `ghcr.io/<owner>/chess-*` are created private on the first push; the cluster pulls them with the `ghcr-pull` token.

### Access (GKE)

Nothing in the cluster is reachable from the internet. The gateway proxy Service is `ClusterIP` (`envoyService.type` in `platform/gateway/chess-gateway.yaml`), so GKE creates no load balancer and no public IP; the Gateway only accepts routes from `chess-dev` and `chess-stage`. The only public endpoint is the GKE API, limited to `api_allowed_cidr` plus Google IAM, and every way in goes through it:

```bash
deploy/k8s/admin-ui.sh     # envs http://{dev,stage}.chess.localhost:8090 (gateway), Argo CD :8080, Kibana :5601, Headlamp :4466
```

- Each forward listens on `127.0.0.1` only and restarts when its pod restarts; Ctrl+C stops all of them. Browsers resolve `*.localhost` to `127.0.0.1`, so no DNS or `/etc/hosts` is needed.
- The env redirect URLs (`GOOGLE_REDIRECT_URL`, `STRIPE_CHECKOUT_SESSION_*` in the overlays) carry port `8090` to match the forward. Google sign-in needs `http://<env>.chess.localhost:8090/authorization/google` registered on the OAuth client.
- Stripe webhooks cannot reach a private cluster; for payment tests forward them with the Stripe CLI (`stripe listen --forward-to`) to core through `localhost:8090`.
- Why private: one user, and every public admin login page or app endpoint faces scanners and future CVEs; Certificate Transparency logs publish any hostname a certificate covers, so obscure names hide nothing. Going public later means a reserved IP, a LoadBalancer Service, HTTPS (cert-manager) and real hostnames; the admin UIs would then still stay behind a second gate (Google sign-in on Envoy, an IP allowlist, IAP or a VPN).

### Local cluster (minikube)

`ClusterSecretStore gcp` only works on GKE. On minikube `chess-third-party` and `ghcr-pull` never sync, so `core` does not start (its `envFrom` requires `chess-third-party`) until those two Secrets are created by hand in each env namespace. Bootstrap as in [Bootstrap](#bootstrap) without the `terraform` and `gcloud` lines, creating `chess-repo` from the key file.

```bash
minikube start --cpus 8 --memory 11g                                  # docker driver
minikube tunnel                                                       # own terminal, asks for sudo; gateway on 127.0.0.1:80
kubectl --context minikube -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d | pbcopy   # Argo CD user admin
kubectl --context minikube -n kube-system create token headlamp-admin --duration=8h | pbcopy   # Headlamp sign-in token
```

With the tunnel running: http://dev.chess.localhost, http://stage.chess.localhost. Browsers resolve `*.localhost` to `127.0.0.1`.

The repository is private, so Argo CD needs a read-only deploy key and the cluster a token for GHCR:

```bash
ssh-keygen -t ed25519 -N '' -C argocd-chess -f ~/.ssh/argocd-chess   # GitHub → repo Settings → Deploy keys → add ~/.ssh/argocd-chess.pub, read-only
```

Store the private key in Secret Manager as `argocd-repo-key` and a classic token with only `read:packages` in `ghcr-pull` (see [Bootstrap](#bootstrap)). A deploy key reads one repository and never expires; a fine-grained token would expire, and GHCR still does not accept fine-grained tokens.

Reaching the gateway: on the minikube docker driver the node IP is not routable from macOS and the gateway's `LoadBalancer` Service stays `<pending>` (Gateway `Programmed=False AddressNotAssigned`) until something assigns an address:

| Option | Pros | Cons |
| --- | --- | --- |
| `minikube tunnel` (chosen) | Real LoadBalancer address `127.0.0.1:80`, no port in any URL, nothing baked into images, loopback only | `sudo` prompt, one more foreground process |
| `kubectl -n envoy-gateway-system port-forward svc/chess-gateway 18080:80` | No root | Port in every URL (and in the backend redirect URLs), dies when the envoy pod restarts, tunnels through the API server |
| Recreate minikube with `--ports=80:30080` and the gateway Service as NodePort 30080 | No process at all | Needs `minikube delete` (all cluster data) and binds `0.0.0.0:80`, publishing the cluster to the LAN |

Images without CI: the overlays start at tag `local`, and an image already on the node wins over a pull (`IfNotPresent`), so building into the node's Docker daemon is enough:

```bash
eval "$(minikube -p minikube docker-env)"
docker build -f apps/backend/api/Dockerfile --target runtime -t ghcr.io/danyla1203/chess-api:local .
docker build -f apps/backend/api/Dockerfile --target migrate -t ghcr.io/danyla1203/chess-api-migrate:local .
docker build -f apps/backend/game-svc/Dockerfile -t ghcr.io/danyla1203/chess-game-svc:local .
docker build -f apps/frontend/Dockerfile -t ghcr.io/danyla1203/chess-frontend:local .
```

Manifest changes go through Git: Argo CD self-heals anything applied by hand. Preview a change against the live env with `kubectl kustomize deploy/k8s/overlays/dev | kubectl diff --server-side -f -`; to run a branch, push it and set the env's `revision` in `platform/argocd/chess.yaml` (merged into `main`, the root app applies it).

The env from before Argo CD lived in namespace `chess` (helm releases `redis` and `postgres`, apps applied by the removed `deploy-apps.sh`). Nothing manages it any more; scale it down (`kubectl -n chess scale deploy --all --replicas=0`, Redis likewise, `kubectl -n chess annotate cluster.postgresql.cnpg.io/postgres cnpg.io/hibernation=on`) and delete it when its data is no longer needed: `helm -n chess uninstall redis postgres && kubectl delete namespace chess`.

### Startup order

Kubernetes has no `depends_on`, and ordering would only help at boot anyway. Instead every process starts without its dependencies and readiness keeps traffic away until they are up, so a cold start (`minikube start` after a stop, a node reboot) converges with no init waits and no CrashLoopBackOff:

| Dependency | Behaviour |
| --- | --- |
| core -> Redis | `listen` no longer waits for Redis: `RedisIoAdapter.connect()` builds the Socket.IO adapter on not-yet-connected ioredis clients and `main.ts` does not await it. ioredis queues commands and reconnects; the subscriber client has `maxRetriesPerRequest: null`, so the adapter's initial `PSUBSCRIBE` waits through any outage instead of failing after ~20 retries (a failed subscribe is never re-sent and would silently break cross-pod emits). `/health/live` answers at once, `/health/ready` is 503 until Redis answers |
| core -> Postgres | `PrismaService.$connect()` with the pg adapter does not open a connection, so a missing database never stops the process; queries fail and `/health/ready` reports `database: down` until it is back |
| core migrate -> Postgres | The `migrate` init container fails with P1001 while Postgres starts and the kubelet retries it (10s, 20s, 40s ...); on a cold start that is under a minute. No wait loop |
| game-svc -> Redis | Starts serving immediately, gRPC health `NOT_SERVING` until Redis answers |
| Redis readiness | `redis-cli ping \| grep -qx PONG`: `redis-cli` exits 0 even for `-LOADING` or a wrong password, so the old probe published the endpoint before the AOF was loaded |
| Argo CD sync | Sync waves: ExternalSecrets (-2), Postgres and Redis (-1), apps (0). A wave starts when the previous one is healthy, so on a first sync the Secrets exist before any pod references them. Only the first sync; after that the behaviour above applies |
| Platform tools | Sync waves of `Application platform`, see [Platform applications](#platform-applications) |
| `strimzi` -> `monitoring` namespace | `Namespace monitoring` in wave -5 |

Not coupled on purpose:

- core does not wait for game-svc. Its REST routes work without game-svc, and an init wait would turn a game-svc outage into a core outage. gRPC calls before game-svc is Ready fail fast with `UNAVAILABLE` (one retry); grpc-js re-resolves the headless DNS with backoff (1s growing to 120s max) after a failed resolution, so after a long game-svc outage the first successful call can lag. Alternatives: lower `grpc.max_reconnect_backoff_ms` / `grpc.dns_min_time_between_resolutions_ms` in `CLIENT_CHANNEL_OPTIONS`, or xDS / a mesh that pushes endpoints instead of polling DNS.
- `/health/ready` on core includes Redis and Postgres, so a Redis outage takes every core pod out of the Service at once (REST that does not need Redis goes 503 too). That is a deliberate fail-closed choice; the alternative is readiness on the process only plus per-request degradation.
- Collectors (`otel-agent`, `otel-cluster`, `otel-gateway`) start before Kafka/Elasticsearch on a cold node; the Kafka client (franz-go) and the Elasticsearch exporter connect lazily and retry from the persistent queue, so they never crash-loop.
- Single-replica operators (Strimzi, cert-manager) exit when they miss a lease renewal under load (a big image build in the same Docker VM starves the API server); they restart cleanly. Disabling leader election for 1 replica (`leaderElection.enable: false` on Strimzi) would remove those restarts.

Teardown, from least to most destructive:

```bash
kubectl --context minikube -n chess-stage scale deploy --all --replicas=0   # pause an env; Argo CD scales it back unless auto-sync is off
kubectl --context minikube delete namespace chess-stage                     # after removing stage from the ApplicationSet: users and games are lost
minikube delete                                                             # the whole cluster, platform and data
```

One platform tool goes away by deleting its file in `platform/argocd/` (see [Platform applications](#platform-applications)). Removing an env from the generator deletes its `Application` but not its resources (no `resources-finalizer` on the template, on purpose: a typo in the generator must not drop a database); delete the namespace to finish.

### Images

All images build from the **repo root** as context, because the apps depend on workspace packages (`@chess/contract`, `@chess/ui`, `@chess/backend-kit`, `@chess/game-protocol`). Each Dockerfile runs `turbo prune <app> --docker`, installs from the pruned `json/` + `pnpm-lock.yaml` with pnpm (corepack, version from `packageManager`), then builds with `pnpm turbo run build --filter=<app>`. `pnpm-workspace.yaml` is part of the pruned output, so its `allowBuilds` list (bcrypt, prisma engines, ...) applies inside Docker too. The root `.dockerignore` keeps `node_modules`, build output, `.env` files and `deploy/` out of the context. CI builds with Buildx and a GitHub Actions layer cache per image.

| Image               | Dockerfile                                       | Contents                                                                                 |
| ------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `chess-api`         | `apps/backend/api/Dockerfile` target `runtime`   | `pnpm deploy --prod` output + `dist` + generated Prisma client; runs `core`              |
| `chess-api-migrate` | `apps/backend/api/Dockerfile` target `migrate`   | Full workspace install; runs `prisma migrate deploy` (init container of `core`)          |
| `chess-game-svc`    | `apps/backend/game-svc/Dockerfile`               | `pnpm deploy --prod` output + `dist`; no Prisma, Stripe or Google SDKs (about a third of the api `node_modules`) |
| `chess-frontend`    | `apps/frontend/Dockerfile`                       | Next.js standalone output; `node apps/frontend/server.js` on port 3000 as user `node`; same-origin bundle, one image for every env |

A new deployable service needs a Deployment in `base/`, its image in both overlays, a row in the `images` matrix and an entry in `IMAGES` in `.github/workflows/ci.yml`.

### Frontend build-time variables

Next.js inlines every `NEXT_PUBLIC_*` variable into the JavaScript bundle during `next build`; setting them on the running container does nothing. The defaults in `apps/frontend/Dockerfile` make the bundle host-independent:

| Build arg              | Default | Effect |
| ---------------------- | ------- | ------ |
| `NEXT_PUBLIC_API_HOST` | `/api`  | REST calls go to `/api/...` on the page's own origin |
| `NEXT_PUBLIC_WS_HOST`  | empty   | Socket.IO connects to the page's origin, namespace `/game`, path `/socket.io` |
| `NEXT_PUBLIC_HOST`     | empty   | Links back into the app are relative |

Pass build args only for a split-origin deployment (API on its own domain); `pnpm dev` keeps absolute URLs from `apps/frontend/.env.local`. The backend side of the public URLs is per env in the overlays' `configMapGenerator` (`GOOGLE_REDIRECT_URL`, `STRIPE_CHECKOUT_SESSION_SUCCESS_URL`, `STRIPE_CHECKOUT_SESSION_CANCEL_URL`); each env's Google redirect URL must also be registered in the Google console.

### Routing

Each env has one `HTTPRoute chess` on the platform Gateway, hostname `<env>.chess.localhost` (overlay patch):

- `/socket.io` -> core, no request timeout, so WebSockets stay open.
- `/api/*` -> core with the prefix stripped (`URLRewrite`, `ReplacePrefixMatch: /`), so core keeps its routes (`/auth/*`, `/user`, `/payments/*`); 30s timeout.
- everything else -> frontend, 30s timeout.

Before, routing was by host (`chess.localhost` -> frontend, `api.chess.localhost` -> core) because the paths collide: the frontend has a page at `/user` and core has `GET /user`. The `/api` prefix removes the collision, and one origin means one image for every env, no CORS preflight and same-site cookies. Trade-off: core does not see the public path, so any absolute URL it hands out must include `/api` (none today; a Stripe webhook would be `http://<env>.chess.localhost/api/payments/webhook`). Alternative: `app.setGlobalPrefix('api')` in Nest and no rewrite, which keeps the public and internal paths equal but couples core to the edge layout.

core calls game-svc over gRPC at `GAME_SVC_GRPC_TARGET` (`dns:///game-svc-grpc:50051` in `chess-config`). The Service is headless on purpose: gRPC keeps one long-lived HTTP/2 connection, so a `ClusterIP` Service would pin each core pod to a single game-svc pod. With the headless Service the client resolves every pod IP and balances calls with `round_robin`, and retries a call once on `UNAVAILABLE`. game-svc drains in-flight calls on `SIGTERM` (`preStop` sleep, then a graceful gRPC shutdown), so a rolling update does not drop commands.

Redis is the only broker left: game-svc writes `game.ended` to the `{chess}:events` stream, core's `history` consumer group reads it, and game-svc pushes socket events through the Redis emitter.

Logs go to stdout as JSON; the `otel-agent` on the node tails them. Traces and metrics go over OTLP to `otel-agent.monitoring:4318`, whose Service has `internalTrafficPolicy: Local`, so a pod always reaches the agent on its own node. Sockets use the `websocket` transport only, so the `core` Service needs no session affinity.

The listener is plain HTTP; for TLS add an HTTPS listener to `platform/gateway/chess-gateway.yaml` with a `certificateRefs` secret (cert-manager can issue it) and a hostname.

## Web interfaces

Not public: none of these has a route on the gateway. `deploy/k8s/admin-ui.sh` port-forwards them (and the gateway for the envs) on `127.0.0.1` through the current kube context; see [Access (GKE)](#access-gke).

| UI       | Open with                                                                                                                           | Use it for                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kibana   | http://localhost:5601, user `elastic` (password below) | Traces and service map (Observability → APM), logs (Discover, `logs-*`), metrics (`metrics-*`). Dashboards **Chess overview** and the rest of the Chess set, rules under Stack Management → Rules. User `elastic` |
| Headlamp | http://localhost:4466, token from `kubectl -n kube-system create token headlamp-admin --duration=8h` | Live pod state, restarts, events, container logs, shell into a pod                                                                                          |
| Argo CD  | http://localhost:8080, user `admin`, password from `argocd-initial-admin-secret` | Sync state and diff per env, resource tree, rollout history, manual sync or rollback                                                                        |

Kibana `elastic` password:

```bash
kubectl -n monitoring get secret elasticsearch-es-elastic-user -o jsonpath='{.data.elastic}' | base64 -d
```

### Kibana dashboards

`platform/charts/telemetry-init/files/chess-dashboards.ndjson` holds five dashboards, split by audience and by the question they answer rather than one wall of panels. A links bar on each one jumps to the others and keeps the time range and filters; the **Service** control filters by `resource.attributes.service.name`.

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

Headlamp sign-in: `kubectl --context minikube -n kube-system create token headlamp-admin --duration=8h | pbcopy` issues a token for ServiceAccount `kube-system/headlamp-admin` (bound to `cluster-admin` by the `headlamp` release) through the TokenRequest API. It expires after the given duration and is never stored in the cluster, so there is nothing to rotate or leak from etcd; sign in again when it expires. For a shared cluster use a narrower ClusterRole (`view`) or OIDC. The Headlamp pod's own ServiceAccount `headlamp` has no binding, so a shell in that pod does not get cluster-admin.

Dead events: `kubectl -n chess-dev exec statefulset/redis -- redis-cli -a "$REDIS_PASSWORD" XRANGE '{chess}:events:dead' - +`.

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

The alerts are Elasticsearch query rules in ES|QL mode (`platform/charts/telemetry-init/files/chess-alerts.rules.ndjson`, ids `chess-*`, tags `chess` + severity). Each runs every minute over a 2m (clock leader) or 5m window and fires when the query returns a row; `ChessEventLag` creates one alert per consumer group (`groupBy: row`). They were ported from the removed `PrometheusRule chess`: Prometheus `for:` maps to the rule's alert delay (consecutive matching runs): 1 for the clock leader, 10 for move latency, 5 for the rest. The clock-leader query `COALESCE`s a missing series to 0, which replaces `absent()`.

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
          value: service.namespace=chess,deployment.environment.name=$(DEPLOYMENT_ENVIRONMENT),k8s.pod.name=$(POD_NAME)
```

The agent only tails `/var/log/pods/chess-*_*` (every env namespace); add a pattern to `config.receivers.file_log.include` in `platform/values/otel-agent.yaml` to collect another namespace. The Postgres scrape in `platform/values/otel-cluster.yaml` lists the env namespaces too.

## Secrets and variables

No secret material is in Git or in a local file: passwords are generated in the cluster, third-party values come from GCP Secret Manager, and the env manifests only reference Secrets by name.

| Secret / config | Keys | Created by |
| --- | --- | --- |
| `<env>/redis-credentials` | `password`, `uri` (`REDIS_URL` of core and game-svc; Redis `--requirepass`) | `ExternalSecret` from `Password` generator `redis-password`, `refreshPolicy: CreatedOnce` |
| `<env>/chess-jwt` | `JWT_SECRET` (envFrom in core) | `ExternalSecret` from generator `jwt-secret`, created once |
| `<env>/chess-third-party` | `STRIPE_KEY`, `STRIPE_SECRET`, `STRIPE_WEBHOOK_SECRET`, `SG_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_SECRET` (envFrom in core) | `ExternalSecret` extracting the JSON keys of Secret Manager secret `chess-third-party` through `ClusterSecretStore gcp`, refreshed hourly |
| `<env>/ghcr-pull` | `.dockerconfigjson` (`imagePullSecrets` of every pod) | `ExternalSecret` templating Secret Manager secret `ghcr-pull` (`username`, `token`), refreshed hourly |
| `<env>/postgres-app` | `username`, `password`, `uri`, `host`, `dbname`, ... (`DATABASE_URL` of core and migrate) | CloudNativePG |
| `<env>/chess-config-<hash>` | `ENV`, `DEPLOYMENT_ENVIRONMENT`, JWT lifetimes, `GAME_SVC_GRPC_TARGET`, OTel intervals, redirect URLs | `configMapGenerator` in `base/`, merged by the overlay |
| Secret Manager `chess-third-party`, `ghcr-pull` | one JSON object each: the source values for the env Secrets above | `deploy/terraform/gcp/secrets.tf` creates them empty and grants External Secrets `secretAccessor` on these two only; values are added with `gcloud secrets versions add`, never through Terraform (they would land in the state file) |
| `argocd/chess-repo` | `type`, `url`, `sshPrivateKey` (label `argocd.argoproj.io/secret-type: repository`) | by hand at bootstrap, from Secret Manager secret `argocd-repo-key` (External Secrets has no access to it) |
| `monitoring/otel-writer-user`, `otel-writer-role` | Elasticsearch file-realm user and role for `otel-gateway` | `telemetry` app: `ExternalSecret` from generator `otel-writer-password`, created once; the role is a plain Secret in Git |
| `monitoring/elasticsearch-es-elastic-user` | Kibana `elastic` password | ECK |
| Pod env | `PORT`, `HEALTH_PORT`, `GRPC_PORT`, `OTEL_*`, `POD_NAME` | Deployments |

Change a third-party key or the GHCR token:

```bash
gcloud secrets versions add chess-third-party --data-file=<json>                                   # a new version; the store reads `latest`
kubectl -n chess-dev annotate externalsecret chess-third-party force-sync="$(date +%s)" --overwrite  # instead of waiting up to 1h
kubectl -n chess-dev rollout restart deploy/core                                                     # pods read Secrets only at start
```

Rotate a generated password: delete the target Secret (`kubectl -n chess-dev delete secret redis-credentials`); ESO generates a new one. Then restart Redis and the apps (Redis keeps the password it started with).

Why ESO with generators instead of a Helm `lookup` that reuses an existing Secret: it works under Argo CD (which renders without cluster access), every env gets its own passwords from the same manifest, and the source store is swappable: replace `ClusterSecretStore gcp` with Vault or AWS Secrets Manager and only `secretStoreRef.name` changes in the two `ExternalSecret`s. Before Secret Manager the store was the Kubernetes provider over a `secrets` namespace filled by a bootstrap chart. Trade-offs: a generated password exists only in its cluster (recreating an env generates new ones, which is fine because Redis keeps none on disk and CloudNativePG owns the Postgres credentials), and ESO becomes a dependency of every rollout of a new env. Alternatives: Sealed Secrets (encrypted in Git, re-seal everything when the cluster key changes), SOPS with KSOPS or helm-secrets (encrypted in Git, the key lives with CI and Argo CD).

## Local development

Day-to-day development runs on the host: `docker compose up -d --wait` (root `compose.yaml`: Postgres, Redis, `--profile otel` for Grafana LGTM) and `pnpm dev` (`turbo watch`). The cluster is for testing deployments, not for the edit loop.

- Run a service on the host against an env: `kubectl -n chess-dev port-forward svc/redis 6379` and `kubectl -n chess-dev port-forward svc/postgres-rw 5432`, then `pnpm --filter api start:dev` (and `pnpm --filter game-svc start:dev`) with `DATABASE_URL` / `REDIS_URL` pointing at `localhost` and the URLs from `kubectl -n chess-dev get secret postgres-app -o jsonpath='{.data.uri}' | base64 -d` and `redis-credentials` (replace the host with `localhost`). OTLP: `kubectl -n monitoring port-forward svc/otel-agent 4318` (logs stay on your terminal, use `LOG_FORMAT=pretty`).
- Integration tests: `pnpm test:integration` recreates the compose `postgres-test` / `redis-test` containers (profile `test`, tmpfs) and runs every package's `test:integration`; CI runs the same compose services.
- The platform plus two envs requests about 9 GiB; start minikube with at least `--memory 11g` (Docker Desktop needs that much plus its own overhead). `components/local-sizing` keeps each env at roughly 0.7 GiB of requests.
