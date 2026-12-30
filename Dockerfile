# syntax=docker/dockerfile:1
FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 SHARP_IGNORE_GLOBAL_LIBVIPS=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# The app only talks to the sign-in service from the server, so nothing here is baked into browser code.
ARG APP_URL=http://localhost:3000
ARG SUPPORT_EMAIL=support@mywillapp.test
RUN APP_URL=$APP_URL NEXT_PUBLIC_SUPABASE_URL=$APP_URL NEXT_PUBLIC_SUPABASE_ANON_KEY=set-when-running \
    NEXT_PUBLIC_SUPPORT_EMAIL=$SUPPORT_EMAIL BUILD_STANDALONE=1 npm run build
RUN npx esbuild src/worker/index.ts scripts/migrate.ts scripts/make-admin.ts scripts/reset-two-step.ts \
    --bundle --platform=node --target=node24 --format=cjs --external:argon2 --external:pino \
    '--define:import.meta.url=__fileUrl' '--banner:js=const __fileUrl = require("node:url").pathToFileURL(__filename).href;' \
    --outdir=dist --entry-names=[name] --log-level=warning && mv dist/index.js dist/worker.js

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/drizzle ./drizzle
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["sh", "-c", "node dist/migrate.js && exec node server.js"]
