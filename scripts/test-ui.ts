/**
 * Starts the test UIs together (`bun run test:ui`):
 *   - Storybook                     http://localhost:6006
 *   - Mock sites (virtual hosts)    http://localhost:<base>  (state mutator direct: <base>+3)
 *   - Playwright UI mode            http://localhost:<ui-port>  (served for a browser)
 *
 * Playwright reuses the running mock server (reuseExistingServer), so nothing binds a port twice.
 * The e2e tests load build/chrome/: run `bun run build` first.
 * Environment: MOCK_BASE_PORT (default 4100), PLAYWRIGHT_UI_PORT (default 9323).
 * Ctrl+C stops every process.
 */
import { existsSync } from "node:fs";
import path from "node:path";

const basePort = Number(process.env.MOCK_BASE_PORT || 4100);
const uiPort = Number(process.env.PLAYWRIGHT_UI_PORT || 9323);
const root = path.resolve(import.meta.dir, "..");
const env = { ...process.env, MOCK_BASE_PORT: String(basePort), FORCE_COLOR: "1" };

if (!existsSync(path.join(root, "build", "chrome", "manifest.json"))) {
  console.warn("[test:ui] build/chrome/ is missing. Run `bun run build` before you run e2e tests.");
}

const services = [
  { name: "mocks", cmd: ["bun", "run", "tests/server/mock-server.ts"] },
  { name: "storybook", cmd: ["bun", "run", "storybook", "--no-open"] },
  { name: "playwright", cmd: ["bunx", "playwright", "test", "--ui-host=127.0.0.1", `--ui-port=${uiPort}`] },
];

const prefix = (name: string) => `[${name.padEnd(10)}] `;

async function pipe(stream: ReadableStream<Uint8Array>, name: string, out: NodeJS.WriteStream): Promise<void> {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of stream) {
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) out.write(prefix(name) + line + "\n");
  }
  if (pending) out.write(prefix(name) + pending + "\n");
}

const children = services.map((s) => {
  const child = Bun.spawn(s.cmd, { cwd: root, env, stdout: "pipe", stderr: "pipe" });
  void pipe(child.stdout, s.name, process.stdout);
  void pipe(child.stderr, s.name, process.stderr);
  return { ...s, child };
});

console.log(
  [
    "",
    "[test:ui] Starting the test UIs:",
    `  Storybook        http://localhost:6006`,
    `  Mock sites       http://localhost:${basePort}  (state mutator: http://localhost:${basePort + 3})`,
    `  Playwright UI    http://localhost:${uiPort}`,
    "  Press Ctrl+C to stop all of them.",
    "",
  ].join("\n")
);

let stopping = false;
function stopAll(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const { child } of children) child.kill();
  setTimeout(() => process.exit(code), 500);
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

// When one service exits, stop the others, so no half-started set stays running.
for (const { name, child } of children) {
  void child.exited.then((code) => {
    if (!stopping) {
      console.error(`[test:ui] ${name} exited with code ${code}. Stopping the other services.`);
      stopAll(code || 1);
    }
  });
}
