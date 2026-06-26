FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .

EXPOSE 8080
# Express must listen on process.env.PORT
CMD ["node", "server.js"] 
