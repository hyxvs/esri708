FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install --omit=dev

COPY src ./src
COPY database ./database

RUN mkdir -p uploads

EXPOSE 3000

CMD ["node", "src/app.js"]
