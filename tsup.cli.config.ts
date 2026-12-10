import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: { cli: "src/cli/index.ts" },
    platform: "node",
    target: "node20",
    format: ["esm"],
    external: ["playwright"],
  },
  {
    entry: { "cli-browser": "src/cli/browser.ts" },
    platform: "browser",
    target: "es2020",
    format: ["iife"],
    globalName: "StyleHelperTerminal",
  },
]);
