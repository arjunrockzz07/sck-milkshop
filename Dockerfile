# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app
ENV NODE_TLS_REJECT_UNAUTHORIZED=0

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx prisma generate

# Generate the SQL for schema push so we can apply it at runtime
RUN npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script > /app/prisma/init.sql || echo "-- empty" > /app/prisma/init.sql

RUN npm run build

# Stage 2: Run
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/bcryptjs ./node_modules/bcryptjs
COPY --from=builder /app/package.json ./package.json
COPY start.sh ./start.sh

RUN mkdir -p .next/cache public/products && chown -R nextjs:nodejs .next public/products && chmod +x start.sh

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
CMD ["sh", "start.sh"]
