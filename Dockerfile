# Pinned multi-platform manifest. Both services use the same Node release.
FROM node:26.12.1-bookworm-slim@sha256:88e480776c6149ff1d098cd304f44bf18057fb5d284a3329b78162d29821e28c AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,id=harvexi-npm-v1,target=/root/.npm/_cacache \
    npm ci --prefer-offline --ignore-scripts --no-audit --no-fund

FROM dependencies AS checked
COPY web/*.mjs web/tailwind.config.js web/tsconfig.json ./
COPY web/src ./src
COPY web/public ./public
COPY web/scripts/verify-*.cjs ./scripts/
RUN --network=none npm test

# Local MCP image has no production environment, credentials or host mounts.
FROM checked AS checks
RUN chown -R node:node ./src ./scripts ./public ./*.json ./*.js ./*.mjs
COPY --chown=node:node containers/checks.mjs ./
USER node
CMD ["node", "checks.mjs"]

FROM checked AS build
COPY containers/build-web.mjs ./
ARG PUBLIC_CONFIG_HASH
RUN --mount=type=secret,id=public_url,required=true \
    --mount=type=secret,id=public_anon,required=true \
    --network=none node build-web.mjs

FROM base AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:3000/map',{redirect:'error'}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
