FROM node:22-alpine AS base
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN chown node:node /app
USER node

FROM base AS development
RUN npm ci
COPY --chown=node:node . .
EXPOSE 4173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "4173"]

FROM base AS build
RUN npm ci
COPY --chown=node:node . .
RUN npm run build

FROM node:22-alpine AS production
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node server.cjs ./
USER node
EXPOSE 4173
CMD ["node", "server.cjs"]
