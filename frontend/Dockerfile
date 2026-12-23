# Build the static site
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public Supabase values, baked into the site at build time (see vite.config.ts).
ARG SUPABASE_URL=
ARG SUPABASE_PUBLISHABLE_KEY=
ARG SUPPORT_EMAIL=
ARG SUPPORT_PHONE=
ARG SUPPORT_HOURS=
ARG SUPPORT_URL=
ENV SUPABASE_URL=$SUPABASE_URL SUPABASE_PUBLISHABLE_KEY=$SUPABASE_PUBLISHABLE_KEY \
    SUPPORT_EMAIL=$SUPPORT_EMAIL SUPPORT_PHONE=$SUPPORT_PHONE SUPPORT_HOURS=$SUPPORT_HOURS SUPPORT_URL=$SUPPORT_URL
RUN npm run build

# Serve it with nginx, which also forwards /api to the backend
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
