# ── Stage 1: Build React Frontend ──
FROM node:20-alpine AS client-builder
WORKDIR /app/client

COPY placement-tracker/client/package*.json ./
RUN npm ci --legacy-peer-deps

COPY placement-tracker/client/ ./
ENV CI=false
RUN npm run build

# ── Stage 2: Production Server & Static Asset Hosting ──
FROM node:20-alpine AS production
WORKDIR /app

# Install security updates
RUN apk --no-cache add curl dumb-init

ENV NODE_ENV=production
ENV PORT=5000

# Copy and install server dependencies
COPY placement-tracker/server/package*.json ./
RUN npm ci --only=production

# Copy server application code
COPY placement-tracker/server/ ./

# Copy built React frontend assets into public distribution folder
COPY --from=client-builder /app/client/build ./public

# Use standard non-root user for container security
USER node

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:5000/api/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "index.js"]
