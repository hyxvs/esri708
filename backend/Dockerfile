FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci --only=production

COPY src ./src
COPY database ./database

RUN mkdir -p uploads

EXPOSE 3000

CMD ["node", "src/app.js"]
