#Build stage
FROM node:lts-alpine3.22 AS build
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

#Production stage
FROM node:lts-alpine3.22 AS run
WORKDIR /usr/src/app
COPY package*.json .
RUN npm ci --omit=dev
COPY --from=build /usr/src/app/dist .
CMD ["node", "server.js"]
