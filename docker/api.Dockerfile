# Development image for the API. Source is bind-mounted by docker-compose.yml.
FROM node:24-alpine

RUN npm install -g pnpm@12

WORKDIR /repo

# Install dependencies from the manifests only, so this layer is cached until they change.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --filter @poopal/api...

EXPOSE 8787
CMD ["pnpm", "--filter", "@poopal/api", "run", "dev"]
