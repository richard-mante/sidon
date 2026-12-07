import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {createDesktopEnvironment} from "./dev-environment.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = createDesktopEnvironment();

const vite = spawn("pnpm", ["--filter", "@sidon/desktop", "dev"], {
  cwd: root,
  env,
  stdio: "inherit",
});

let tauri;
let stopping = false;

function stop() {
  if (stopping) return;
  stopping = true;
  vite.kill("SIGTERM");
  if (tauri) tauri.kill("SIGTERM");
}

process.once("SIGINT", stop);
process.once("SIGTERM", stop);

async function waitForVite() {
  const deadline = Date.now() + 30_000;

  while (Date.now() < deadline) {
    if (vite.exitCode !== null) {
      throw new Error("Vite exited before it became ready.");
    }

    try {
      const response = await fetch("http://127.0.0.1:1420", {
        signal: AbortSignal.timeout(500),
      });

      if (response.ok) return;
    } catch {
      // Vite is not ready yet.
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error("Vite did not become ready within 30 seconds.");
}

try {
  await waitForVite();

  tauri = spawn(
    "pnpm",
    ["exec", "tauri", "dev", "--config", "native/tauri/src-tauri/tauri.conf.json"],
    {
      cwd: root,
      env,
      stdio: "inherit",
    },
  );

  const code = await new Promise((resolve) => tauri.once("exit", resolve));
  stop();
  process.exitCode = typeof code === "number" ? code : 1;
} catch (error) {
  console.error(error);
  stop();
  process.exitCode = 1;
}
