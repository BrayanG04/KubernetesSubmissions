FROM node:24-alpine

WORKDIR /app
RUN npm install --omit=dev pg nats
COPY index.js .

USER node
CMD ["node", "index.js"]