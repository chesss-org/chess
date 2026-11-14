FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat openssl \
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
RUN turbo prune api --docker

FROM base AS installer
WORKDIR /repo
COPY --from=prune /repo/out/json/ ./
COPY --from=prune /repo/out/pnpm-lock.yaml /repo/out/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY --from=prune /repo/out/full/ ./

FROM installer AS migrate
WORKDIR /repo/apps/backend/api
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

FROM installer AS build
RUN pnpm turbo run build --filter=api
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm --filter=api deploy --prod --store-dir /pnpm/store /prod/api
RUN node -e "const p=require('path'),f=require('fs'),r=d=>p.resolve(f.realpathSync(require.resolve('@prisma/client/package.json',{paths:[d]})),'../../../.prisma');f.cpSync(r(process.argv[1]),r(process.argv[2]),{recursive:true})" -- /repo/apps/backend/api /prod/api \
  && cd /prod/api \
  && node -e "require('@prisma/client').PrismaClient; require('@chess/contract'); require('@chess/backend-kit/logger'); require('@chess/game-protocol/grpc'); require('bcrypt')"

FROM node:24-alpine AS runtime
RUN apk add --no-cache openssl tini
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /prod/api/package.json ./
COPY --from=build /prod/api/node_modules ./node_modules
COPY --from=build /repo/apps/backend/api/dist ./dist
USER node
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
