import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Explanation, explain } from "../src/index";

declare global {
  interface Window {
    styleHelperExplain: typeof explain;
  }
}

const moduleUrl = "data:text/javascript;base64,"
  + readFileSync(new URL("../dist/index.js", import.meta.url)).toString("base64");

async function loadLibrary(page: Page) {
  await page.addScriptTag({
    type: "module",
    content: "import { explain } from " + JSON.stringify(moduleUrl) + "; window.styleHelperExplain = explain;",
  });
  await page.waitForFunction(() => typeof window.styleHelperExplain === "function");
}

async function inspect(page: Page, selector: string, property: string): Promise<Explanation> {
  const result = await page.evaluate(
    ([target, name]) => window.styleHelperExplain(target, name),
    [selector, property],
  );
  if (!result.ok) throw new Error(result.message);
  return result;
}

test("reports input errors and supports same-origin iframe Elements", async ({ page }) => {
  await page.setContent('<iframe srcdoc="<div id=box style=width:23px></div>"></iframe>');
  await loadLibrary(page);
  const result = await page.evaluate(() => {
    const inspect = window.styleHelperExplain;
    const frame = document.querySelector("iframe")!.contentDocument!;
    return [
      inspect("[", "width"), inspect(".missing", "width"), inspect("iframe", "not-a-property"),
      inspect(document.createElement("div"), "width"), inspect(frame.querySelector("#box")!, " WIDTH "),
    ];
  });
  expect(result).toMatchObject([
    { ok: false, code: "invalid-selector" }, { ok: false, code: "no-match" },
    { ok: false, code: "invalid-property" }, { ok: false, code: "detached-element" },
    { ok: true, property: "width", resolvedValue: "23px" },
  ]);
});

test("uses matched selector branches, importance and source order", async ({ page }) => {
  await page.setContent(
    '<style>.box, #absent { width: 65px !important }'
    + '@media (min-width: 1px) { @supports (display: flex) { #box { width: 70px !important } } }'
    + '#box { width: 75px !important } @media (max-width: 1px) { #box { width: 1px !important } }</style>'
    + '<div class="box" id="box" style="width: 90px"></div>',
  );
  await loadLibrary(page);
  const result = await inspect(page, "#box", "width");
  expect(result.resolvedValue).toBe("75px");
  expect(result.cascade.declarations.map(({ value }) => value)).toEqual(["65px", "70px", "75px", "90px"]);
  expect(result.cascade.declarations[0].specificity).toEqual([0, 1, 0]);
  expect(result.cascade.leadingAuthorDeclaration).toMatchObject({ selector: "#box", value: "75px", important: true });
  expect(result.diagnostics.some(({ code }) => code === "author-cascade")).toBe(true);

  await page.locator("#box").evaluate((element) => element.style.setProperty("width", "90px", "important"));
  expect((await inspect(page, "#box", "width")).cascade.leadingAuthorDeclaration).toMatchObject({
    source: "inline", value: "90px",
  });
});

test("takes measurements and reports sizing, flexbox and overflow evidence", async ({ page }) => {
  await page.setContent(
    '<style>#parent { display: flex; width: 120px; overflow: hidden }'
    + '#child { width: 300px; max-width: 200px; flex: 0 0 250px; padding: 10px }'
    + '#nested { width: 300px }</style>'
    + '<div id="parent"><div id="child"><div id="nested">Text</div></div></div>',
  );
  await loadLibrary(page);
  const child = await inspect(page, "#child", "width");
  expect(child.resolvedValue).toBe("200px");
  expect(child.diagnostics.map(({ code }) => code)).toEqual(expect.arrayContaining([
    "max-size-boundary", "content-box-sizing", "flex-main-size", "flex-auto-minimum",
    "content-overflow", "ancestor-clipping",
  ]));
  const parent = await inspect(page, "#parent", "overflow-x");
  expect(parent.diagnostics.find(({ code }) => code === "content-overflow")).toMatchObject({
    confidence: "observed",
    evidence: expect.arrayContaining([{ subject: "element", field: "overflow-x", value: "hidden" }]),
  });
});

test("marks inheritance as possible and keeps custom property spelling", async ({ page }) => {
  await page.setContent('<div style="color: red; --Brand: tomato"><span id="child"></span></div>');
  await loadLibrary(page);
  expect((await inspect(page, "#child", "color")).diagnostics).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: "possible-inheritance", confidence: "possible" }),
  ]));
  expect(await inspect(page, "#child", "--Brand")).toMatchObject({
    property: "--Brand", resolvedValue: "tomato",
  });
  expect((await inspect(page, "#child", "--brand")).resolvedValue).toBe("");
});

test("preserves browser values while withholding rankings for uncertain rules", async ({ page }) => {
  await page.setContent('<style>@layer base { #box { width: 100px } }'
    + ':is(#box, p) { width: 80px } #box { height: 40px; block-size: 30px }</style><div id="box"></div>');
  await loadLibrary(page);
  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "80px", cascade: { leadingAuthorDeclaration: null },
    limitations: expect.arrayContaining([
      expect.objectContaining({ code: "unsupported-rule" }),
      expect.objectContaining({ code: "unknown-specificity" }),
    ]),
  });
  expect(await inspect(page, "#box", "height")).toMatchObject({
    resolvedValue: "30px", cascade: { leadingAuthorDeclaration: null },
    limitations: expect.arrayContaining([expect.objectContaining({ code: "logical-sizing" })]),
  });
});

test("reports inaccessible cross-origin CSS without losing the browser value", async ({ page }) => {
  await page.route("https://app.test/", (route) => route.fulfill({
    contentType: "text/html",
    body: '<link rel="stylesheet" href="https://css.test/site.css"><div id="box" style="width: 80px"></div>',
  }));
  await page.route("https://css.test/site.css", (route) => route.fulfill({
    contentType: "text/css",
    body: "#box { width: 45px !important }",
  }));
  await page.goto("https://app.test/");
  await loadLibrary(page);
  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "45px", cascade: { leadingAuthorDeclaration: null },
    limitations: expect.arrayContaining([
      expect.objectContaining({ code: "inaccessible-stylesheet", stylesheet: "https://css.test/site.css" }),
    ]),
  });
});

test("flags elements with no layout box", async ({ page }) => {
  await page.setContent('<div hidden><div id="box" style="width: 80px"></div></div>');
  await loadLibrary(page);
  const result = await inspect(page, "#box", "width");
  expect(result.diagnostics).toEqual([]);
  expect(result.limitations).toEqual(expect.arrayContaining([expect.objectContaining({ code: "no-layout-box" })]));
});
