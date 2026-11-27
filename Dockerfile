FROM node:22-bookworm-slim
WORKDIR /orbit
COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
RUN npm ci
COPY . .
USER node
