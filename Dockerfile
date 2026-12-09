# syntax=docker/dockerfile:1
# Nirmaan One: three stages. "tools" has everything (for datagen, seed, tests); "runner" is the small production image.

FROM node:22-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS tools
COPY --from=deps /app/node_modules ./node_modules
COPY . .
CMD ["npm", "run", "seed"]

FROM tools AS build
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN useradd --system --uid 1001 nirmaan && mkdir -p /app/data && chown nirmaan /app/data
COPY --from=build --chown=nirmaan /app/.next/standalone ./
COPY --from=build --chown=nirmaan /app/.next/static ./.next/static
COPY --from=build --chown=nirmaan /app/drizzle ./drizzle
USER nirmaan
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://localhost:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
