FROM node:24-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY public ./public
COPY tests ./tests

USER node

EXPOSE 3000

CMD ["node", "src/index.js"]