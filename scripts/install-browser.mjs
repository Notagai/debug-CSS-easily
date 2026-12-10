import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const skip = process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD ?? "";
if (process.argv.includes("--manual") || !["1", "true"].includes(skip.toLowerCase())) {
  const require = createRequire(import.meta.url);
  const manifest = require.resolve("playwright/package.json");
  const cli = join(dirname(manifest), require(manifest).bin.playwright);
  const dependencies = process.argv.includes("--with-deps") ? ["--with-deps"] : [];
  const result = spawnSync(process.execPath, [cli, "install", "--only-shell", ...dependencies, "chromium"], {
    stdio: "inherit",
  });
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}
