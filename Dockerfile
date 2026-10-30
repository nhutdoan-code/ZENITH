# Build giao diện rồi chạy máy chủ (API + web) trong một container
FROM node:22-slim AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production DATA_DIR=/data PORT=3001
WORKDIR /app
COPY server/package*.json server/
RUN npm --prefix server ci --omit=dev --omit=optional
COPY server server
COPY src/data src/data
COPY --from=web /app/dist dist
VOLUME /data
EXPOSE 3001
CMD ["node", "server/index.js"]
