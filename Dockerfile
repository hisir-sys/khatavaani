# syntax=docker/dockerfile:1
# Interim image: serves the single-file prototype (legacy/index.html) so that
# `docker compose up` always shows a working KhataVaani. Replaced by the
# multi-stage Expo web build once that is verified.
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY legacy/ /usr/share/nginx/html/
EXPOSE 3000
