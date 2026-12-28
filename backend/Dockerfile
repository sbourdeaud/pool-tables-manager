# syntax=docker/dockerfile:1

# ---- Dependencies + Prisma contract check (build stage) ----------------------
FROM node:24.24.0-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
# npm ci + cache cleanup in the same layer: installing with `npm install`
# otherwise leaves a ~300 MB npm cache inside the final image.
# Remove dependency source maps here so the pruned tree is what gets copied.
RUN npm ci --omit=dev \
    && npm cache clean --force \
    && find node_modules -name '*.map' -type f -delete

# Prisma 8 has no client generation: the runtime reads the committed contract
# (src/prisma/contract.json). Check that it matches prisma/contract.prisma.
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src/prisma ./src/prisma
RUN cp src/prisma/contract.json /tmp/committed-contract.json \
    && DATABASE_URL="postgres://build:build@localhost:5432/build" PRISMA_DISABLE_TELEMETRY=1 ./node_modules/.bin/prisma contract emit --no-interactive >/dev/null \
    && cmp src/prisma/contract.json /tmp/committed-contract.json \
    && rm /tmp/committed-contract.json

# ---- Runtime ------------------------------------------------------------------
FROM node:24.24.0-alpine AS runtime
ENV NODE_ENV=production
# The Prisma CLI runs at startup (migrations); keep it from sending usage data.
ENV PRISMA_DISABLE_TELEMETRY=1
WORKDIR /app

# bash for the entrypoint; PostgreSQL client tools for database backup/restore.
RUN apk add --no-cache bash postgresql-client

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma.config.ts ./
COPY . .

RUN chmod +x docker-entrypoint.sh \
    && cp docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
