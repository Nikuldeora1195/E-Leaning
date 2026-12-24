# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PORT=5000

WORKDIR /app

# Install production dependencies only using locked versions
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source (secrets/uploads/tests excluded via .dockerignore)
COPY config ./config
COPY constants ./constants
COPY controllers ./controllers
COPY middleware ./middleware
COPY models ./models
COPY routes ./routes
COPY scripts ./scripts
COPY services ./services
COPY utils ./utils
COPY app.js server.js ./

# Ensure writable directories exist for non-root runtime user
RUN mkdir -p /app/uploads /app/storage/tmp /app/storage/protected \
    && chown -R node:node /app

USER node

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "const p=process.env.PORT||5000;fetch('http://127.0.0.1:'+p+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Run node directly so SIGTERM/SIGINT reach graceful shutdown handler
CMD ["node", "server.js"]
