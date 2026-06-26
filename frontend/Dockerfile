# Stage 1: Build
FROM node:20-bookworm-slim AS build
WORKDIR /app

RUN apt-get update \
		&& apt-get install -y --no-install-recommends \
			ca-certificates \
			git \
			bzip2 \
			python3 \
			make \
			g++ \
		&& rm -rf /var/lib/apt/lists/*

RUN npm i -g npm@10.9.2

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build -- --configuration production

# Stage 2: Serve with Nginx
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]