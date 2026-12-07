FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV VITE_API_URL=/api
ARG VITE_BACKUP_MANAGEMENT_ENABLED=false
ENV VITE_BACKUP_MANAGEMENT_ENABLED=${VITE_BACKUP_MANAGEMENT_ENABLED}
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/ /srv/
