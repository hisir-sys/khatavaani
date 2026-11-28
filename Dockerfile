# syntax=docker/dockerfile:1

# ---- Stage 1: build the static web export ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Base path: "" when Docker serves at /, "/khatavaani" for GitHub Pages.
ARG EXPO_BASE_URL=""
ENV EXPORT=1 \
    EXPO_BASE_URL=$EXPO_BASE_URL \
    NEXT_PUBLIC_BASE_PATH=$EXPO_BASE_URL \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- Stage 2: serve it with nginx on port 3000 ----
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
EXPOSE 3000
