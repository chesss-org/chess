FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat \
  && npm install -g corepack@latest \
  && corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
  PNPM_HOME=/pnpm \
  TURBO_TELEMETRY_DISABLED=1
ENV PATH=$PNPM_HOME:$PATH

FROM base AS prune
WORKDIR /repo
RUN npm install -g turbo@2.11.10
COPY . .
RUN turbo prune game-svc --docker

FROM base AS installer
WORKDIR /repo
COPY --from=prune /repo/out/json/ ./
COPY --from=prune /repo/out/pnpm-lock.yaml /repo/out/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY --from=prune /repo/out/full/ ./

FROM installer AS build
RUN pnpm turbo run build --filter=game-svc
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm --filter=game-svc deploy --prod --store-dir /pnpm/store /prod/game-svc
RUN cd /prod/game-svc \
  && node -e "require('@chess/contract'); require('@chess/backend-kit/logger'); require('@chess/game-protocol/grpc'); require('fs').accessSync(require('path').join(require.resolve('@chess/game-protocol/grpc'), '../../../proto/chess/game/v1/game.proto'))"

FROM node:24-alpine AS runtime
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /prod/game-svc/package.json ./
COPY --from=build /prod/game-svc/node_modules ./node_modules
COPY --from=build /repo/apps/backend/game-svc/dist ./dist
USER node
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
