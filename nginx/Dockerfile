FROM node:20-alpine AS demo-host-build
WORKDIR /app/demo-host
COPY demo-host/package*.json ./
RUN npm install
COPY demo-host/ ./
RUN npm run build

FROM node:20-alpine AS widget-build
WORKDIR /app/widget
COPY widget/package*.json ./
RUN npm install
COPY widget/ ./
RUN npm run build

FROM node:20-alpine AS admin-build
WORKDIR /app/admin
COPY admin/package*.json ./
RUN npm ci
COPY admin/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=demo-host-build /app/demo-host/dist /usr/share/nginx/html
COPY --from=widget-build /app/widget/dist /usr/share/nginx/html/widget
COPY --from=admin-build /app/admin/dist /usr/share/nginx/html/admin
