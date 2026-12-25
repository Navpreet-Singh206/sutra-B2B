FROM node:22-alpine AS base
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN chown node:node /app
USER node

FROM base AS development
RUN npm ci
COPY --chown=node:node . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

FROM base AS production-deps
RUN npm ci --omit=dev

FROM node:22-alpine AS production
ENV NODE_ENV=production
WORKDIR /app
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=production-deps --chown=node:node /app/package*.json ./
COPY --chown=node:node src ./src
USER node
EXPOSE 3000
CMD ["npm", "start"]
