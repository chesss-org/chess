FROM node:24-alpine AS base
RUN apk add --no-cache libc6-compat \
  && npm install -g corepack@latest \
  && corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
  TURBO_TELEMETRY_DISABLED=1

FROM base AS prune
WORKDIR /repo
RUN npm install -g turbo@2.11.10
COPY . .
RUN turbo prune frontend --docker

FROM base AS installer
WORKDIR /repo
COPY --from=prune /repo/out/json/ ./
COPY --from=prune /repo/out/pnpm-lock.yaml /repo/out/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY --from=prune /repo/out/full/ ./

FROM installer AS build
ARG VITE_API_HOST=/api
ARG VITE_WS_HOST=
ENV VITE_API_HOST=$VITE_API_HOST \
  VITE_WS_HOST=$VITE_WS_HOST
RUN pnpm turbo run build --filter=frontend
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm --filter frontend deploy --prod --legacy --store-dir /pnpm/store /out \
  && cp -r apps/frontend/dist /out/dist

FROM node:24-alpine AS runtime
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production \
  PORT=3000 \
  HOST=0.0.0.0
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/server ./server
COPY --from=build /out/dist ./dist
USER node
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server/main.ts"]
