import { mkdtemp, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { initSettings, loadSettings, saveExpectation, settingsFile } from "../src/cli/settings";

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "stylehelp-test-")); });
afterEach(async () => {
  await rm(join(root, settingsFile), { force: true });
  await rmdir(root);
});

describe(".stylehelp", () => {
  it("is optional and initializes the exact filename without overwriting it", async () => {
    expect((await loadSettings(root)).accepts(join(root, "nested", "page.HTM"))).toBe(true);
    expect(await initSettings(root)).toBe(true);
    await writeFile(join(root, settingsFile), '{"ignore":["archive/**"]}');
    expect(await initSettings(root)).toBe(false);
    expect(await readFile(join(root, ".stylehelp"), "utf8")).toBe('{"ignore":["archive/**"]}');
  });

  it("matches project-relative scope and saves one expectation per page, selector, and property", async () => {
    await writeFile(join(root, settingsFile), '{"include":["public/**/*.html"],"ignore":["public/old/**"]}');
    const page = join(root, "public", "index.html");
    await saveExpectation(root, page, { selector: "#message", property: "color", value: "blue" });
    await saveExpectation(root, page, { selector: "#message", property: "color", value: "red" });
    const settings = await loadSettings(root);
    expect(settings.accepts(page)).toBe(true);
    expect(settings.accepts(join(root, "public", "old", "index.html"))).toBe(false);
    expect(settings.accepts(join(root, "outside.html"))).toBe(false);
    expect(settings.expectationsFor(page)).toEqual([
      { file: "public/index.html", selector: "#message", property: "color", value: "red" },
    ]);
  });
});
