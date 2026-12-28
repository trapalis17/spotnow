FROM node:22-alpine
WORKDIR /app
COPY server ./server
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
ENV NODE_ENV=production PORT=3001 SQLITE_PATH=/app/data/spotnow.sqlite
EXPOSE 3001
CMD ["node","server/index.mjs"]
