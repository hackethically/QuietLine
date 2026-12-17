# QuietLine backend container image (zero runtime dependencies).
FROM node:22-alpine

WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080

USER node
EXPOSE 8080

CMD ["node", "src/index.mjs"]
