FROM node:24-slim AS builder
WORKDIR /app
COPY package*.json ./
COPY stubs stubs
RUN npm ci
COPY tsconfig.json medusa-config.ts react-router.config.ts vite.config.ts cfg.yml ./
COPY src src
COPY public public
RUN find src -name "*.test.ts" -delete
# The build only loads the config, these never end up in the image
RUN POSTGRES_PASSWORD=build JWT_SECRET=build COOKIE_SECRET=build npm run build

FROM node:24-slim AS production
WORKDIR /app
ENV NODE_ENV=production MEDUSA_DISABLE_TELEMETRY=true PATH=/app/node_modules/.bin:$PATH
COPY package*.json ./
COPY stubs stubs
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/.medusa/server ./
COPY --from=builder /app/dist ./dist
COPY cfg.yml .
# Uploaded pictures. A named volume takes over this owner
RUN mkdir static && chown node:node static
USER node
CMD ["medusa", "start"]
