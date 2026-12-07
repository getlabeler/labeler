# E2E regression image: Chromium, Firefox and Microsoft Edge on Linux.
# Build and run it with `bun run test:e2e:docker` (tests/docker/run-e2e.sh).
# Keep the Playwright tag equal to @playwright/test in package.json.
ARG PLAYWRIGHT_VERSION=1.62.1
ARG BUN_VERSION=1.4.5

FROM oven/bun:${BUN_VERSION} AS bun

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx

WORKDIR /app

# Dependencies first, so a source change does not reinstall them.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# The image ships Chromium and Firefox; Edge is installed from Microsoft's apt repository.
RUN bunx playwright install --with-deps msedge

COPY . .
RUN bun run build

# run-e2e.sh copies tests/test-results and tests/playwright-report out of the container.
ENV CI=1
CMD ["bunx", "playwright", "test"]
