#!/usr/bin/env bash
# Full e2e regression in Docker: every Playwright project (chromium, msedge, firefox).
# Extra arguments go to `playwright test`, e.g. `bun run test:e2e:docker --project=msedge`.
# Results are copied to tests/test-results and tests/playwright-report, as on a local run.
set -uo pipefail

cd "$(dirname "$0")/../.."
IMAGE="${LABELER_E2E_IMAGE:-labeler-e2e}"
CONTAINER="labeler-e2e-$$"

docker build -f tests/docker/Dockerfile -t "$IMAGE" . || exit 1

docker run --name "$CONTAINER" --init --ipc=host "$IMAGE" bunx playwright test "$@"
status=$?

rm -rf tests/test-results tests/playwright-report
docker cp "$CONTAINER:/app/tests/test-results" tests/test-results >/dev/null 2>&1
docker cp "$CONTAINER:/app/tests/playwright-report" tests/playwright-report >/dev/null 2>&1
docker rm "$CONTAINER" >/dev/null
echo "Report: tests/playwright-report/index.html"
exit $status
