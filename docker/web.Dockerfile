# Development image for the app's browser build. Source is bind-mounted by docker-compose.yml, and Vite
# reloads the page when a file changes. The native shells (desktop, Android, iOS) run on your machine.
FROM node:24-alpine

RUN npm install -g pnpm@12

WORKDIR /repo

# Install dependencies from the manifests only, so this layer is cached until they change.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/mobile/package.json apps/mobile/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --filter @poopal/mobile...

EXPOSE 1420
# --host 0.0.0.0: Vite listens on localhost by default, which inside a container cannot be reached from the host.
CMD ["pnpm", "--filter", "@poopal/mobile", "exec", "vite", "--host", "0.0.0.0"]
