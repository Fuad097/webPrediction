# Dev image for the Vite frontend (docker-compose mounts the source and runs the dev
# server). Production build/static serving is Phase 7+ and out of scope here.
FROM node:20-alpine

WORKDIR /app

# Install deps first so they cache independently of source changes. In compose the
# node_modules volume keeps these from being shadowed by the bind mount.
COPY package.json package-lock.json* ./
RUN npm install

COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
