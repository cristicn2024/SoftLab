FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL=http://localhost:4000/api
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

FROM nginx:1.27-alpine

# La imagen de Nginx pasa los archivos de templates por envsubst al arrancar.
ENV API_UPSTREAM=http://backend:4000
COPY nginx.conf /etc/nginx/templates/default.conf.template
# Exporta NGINX_RESOLVER antes de que corra envsubst (20-envsubst-on-templates.sh).
# El sed quita retornos de carro por si el archivo se clonó en Windows con CRLF.
COPY docker/15-resolver-dns.envsh /docker-entrypoint.d/15-resolver-dns.envsh
RUN sed -i 's/\r$//' /docker-entrypoint.d/15-resolver-dns.envsh && chmod +x /docker-entrypoint.d/15-resolver-dns.envsh
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
