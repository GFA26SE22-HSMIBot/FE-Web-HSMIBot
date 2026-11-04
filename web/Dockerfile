FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_URL=http://103.162.30.161:8080
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_ROSBRIDGE_URL=ws://localhost:9090
ARG VITE_GAZEBO_STREAM_URL=http://localhost:8080/stream?topic=/camera/image_raw
ARG HSMIBOT_BUILD_REVISION=unknown
ENV VITE_API_URL=$VITE_API_URL \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID \
    VITE_ROSBRIDGE_URL=$VITE_ROSBRIDGE_URL \
    VITE_GAZEBO_STREAM_URL=$VITE_GAZEBO_STREAM_URL
RUN HSMIBOT_BUILD_REVISION="$HSMIBOT_BUILD_REVISION" npm run build

FROM nginxinc/nginx-unprivileged:alpine
ARG HSMIBOT_BUILD_REVISION=unknown
LABEL com.hsmibot.frontend=true \
      org.opencontainers.image.revision=$HSMIBOT_BUILD_REVISION
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
