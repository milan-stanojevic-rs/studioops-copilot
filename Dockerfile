FROM node:24-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM base AS build
RUN npm ci
COPY . .
RUN npm run db:generate && npm run build
# Compressed copies are served to browsers that accept them.
RUN find apps/web/dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' \) -exec gzip -9 -k {} +

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace @studioops/api && npm cache clean --force
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma/schema.prisma apps/api/prisma/
COPY apps/api/prisma/migrations apps/api/prisma/migrations
COPY apps/api/src/lib/load-env.ts apps/api/src/lib/
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
# Files copied from the host keep their permissions, which may exclude the app user.
RUN chmod -R a+rX package.json package-lock.json apps packages
WORKDIR /app/apps/api
# Downloads the migration engine now, because the app user cannot write to node_modules.
RUN npx prisma version
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
