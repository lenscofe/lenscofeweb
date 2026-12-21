# syntax=docker/dockerfile:1.7
# LENS website: production image (Next.js standalone server).
# The build doesn't contact the API, so it runs anywhere (CI included). Public values are build args:
#   docker build \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://lenscoffee.et \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.lenscoffee.et \
#     --build-arg NEXT_PUBLIC_MEDIA_URL=https://s3.aletcloud.com/lens-media \
#     --build-arg NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=lens_coffee_bot \
#     -t lens-web .
# Runtime env: API_URL (internal API address) and REVALIDATE_SECRET.

ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM node:${NODE_VERSION} AS builder
WORKDIR /app
# Defaults are the live AletCloud addresses. AletCloud builds this Dockerfile but does NOT pass
# app variables as build args, so these defaults are what production gets: change them here
# (and redeploy) when an address changes, e.g. for a custom domain.
ARG NEXT_PUBLIC_SITE_URL=https://lenscofe.com
ARG NEXT_PUBLIC_API_URL=https://api.lenscofe.com
ARG NEXT_PUBLIC_MEDIA_URL=https://s3.aletcloud.com
ARG NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=lens_coffee_bot
ARG NEXT_PUBLIC_ADMIN_URL=https://admin.lenscofe.com
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_MEDIA_URL=${NEXT_PUBLIC_MEDIA_URL} \
    NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=${NEXT_PUBLIC_TELEGRAM_BOT_USERNAME} \
    NEXT_PUBLIC_ADMIN_URL=${NEXT_PUBLIC_ADMIN_URL} \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_OUTPUT=standalone
RUN npm run build

FROM node:${NODE_VERSION} AS runner
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
# Kubernetes-based hosts set HOSTNAME to the pod name; bind every interface regardless.
CMD ["sh", "-c", "HOSTNAME=0.0.0.0 exec node server.js"]
