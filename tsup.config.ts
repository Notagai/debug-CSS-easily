import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  platform: "browser",
  target: "es2020",
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
});
