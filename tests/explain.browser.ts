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

test("ranks functional selectors and counts only matching list branches", async ({ page }) => {
  await page.setContent(
    '<style>:scope { width: 10px }'
    + '[data-value="a,b"]:has(> span), #missing { width: 50px }'
    + ':is(#also-missing, .box):where(#box) { width: 60px }'
    + 'div:nth-child(1 of .box) { width: 55px }'
    + ':is(.box, #invalid:stylehelper-fake) { width: 40px }</style>'
    + '<div class="box" id="box" data-value="a,b"><span></span></div>',
  );
  await loadLibrary(page);
  const result = await inspect(page, "#box", "width");
  expect(result.resolvedValue).toBe("60px");
  expect(result.cascade.declarations.map(({ value, specificity }) => [value, specificity])).toEqual([
    ["50px", [0, 1, 1]], ["60px", [1, 0, 0]], ["55px", [0, 2, 1]], ["40px", [0, 1, 0]],
  ]);
  expect(result.cascade.leadingAuthorDeclaration).toMatchObject({ value: "60px" });
});

test("ranks cascade layers before specificity and reverses important layer order", async ({ page }) => {
  await page.setContent('<style>@layer early, late;'
    + '@layer late { .item { width: 40px; height: 40px !important } }'
    + '@layer early { #box { width: 30px; height: 30px !important } }'
    + '.item { height: 20px !important }'
    + '@layer early { @layer nested { .item { height: 25px !important } } }</style>'
    + '<div class="item" id="box"></div>');
  await loadLibrary(page);

  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "40px",
    cascade: { leadingAuthorDeclaration: { value: "40px", layer: ["late"] } },
  });
  expect(await inspect(page, "#box", "height")).toMatchObject({
    resolvedValue: "25px",
    cascade: { leadingAuthorDeclaration: { value: "25px", layer: ["early", "nested"] } },
  });

  await page.locator("#box").evaluate((box) => box.style.setProperty("height", "15px", "important"));
  expect(await inspect(page, "#box", "height")).toMatchObject({
    resolvedValue: "15px", cascade: { leadingAuthorDeclaration: { value: "15px", source: "inline" } },
  });
});

test("ranks layered imports and keeps anonymous layers distinct", async ({ page }) => {
  await page.route("https://app.test/", (route) => route.fulfill({
    contentType: "text/html",
    body: '<style>@layer base, features; @import url("/import.css") layer(features);'
      + '@layer base { #box { width: 25px } }'
      + '@layer { #box { height: 10px } } @layer { #box { height: 15px } }</style><div id="box"></div>',
  }));
  await page.route("https://app.test/import.css", (route) => route.fulfill({
    contentType: "text/css", body: "#box { width: 45px }",
  }));
  await page.goto("https://app.test/");
  await loadLibrary(page);
  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "45px",
    cascade: { leadingAuthorDeclaration: { value: "45px", layer: ["features"] } },
  });
  const height = await inspect(page, "#box", "height");
  expect(height.resolvedValue).toBe("15px");
  expect(height.cascade.leadingAuthorDeclaration?.value).toBe("15px");
  expect(height.cascade.declarations[0].layer).not.toEqual(height.cascade.declarations[1].layer);
});

test("withholds rankings for unresolved logical sizing and conditional groups", async ({ page }) => {
  await page.setContent('<style>@container (width > 0px) { #box { width: 99px } }'
    + '#box { height: 40px; block-size: 30px }</style><div id="box"></div>');
  await loadLibrary(page);
  expect(await inspect(page, "#box", "height")).toMatchObject({
    resolvedValue: "30px", cascade: { leadingAuthorDeclaration: null },
    limitations: expect.arrayContaining([
      expect.objectContaining({ code: "unsupported-rule" }),
      expect.objectContaining({ code: "logical-sizing" }),
    ]),
  });
});

test("reports paused CSS animations without hiding the underlying author rank", async ({ page }) => {
  await page.setContent('<style>@keyframes resize { from { width: 40px } to { width: 100px } }'
    + '#box { width: 20px; color: black; animation: resize 10s linear paused }</style><div id="box"></div>');
  await loadLibrary(page);
  await page.locator("#box").evaluate((box) => { box.getAnimations()[0].currentTime = 5000; });
  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "70px",
    cascade: { leadingAuthorDeclaration: { value: "20px" } },
    effects: [{ kind: "css-animation", name: "resize", progress: 0.5, properties: ["width"], relevance: "direct" }],
    diagnostics: expect.arrayContaining([expect.objectContaining({ code: "animation-effect", confidence: "observed" })]),
  });
  expect(await inspect(page, "#box", "color")).toMatchObject({
    cascade: { leadingAuthorDeclaration: { value: "black" } }, effects: [],
  });
});

test("identifies transitions and script-created animations", async ({ page }) => {
  await page.setContent('<div id="box" style="width: 20px; transition: width 10s linear"></div>');
  await loadLibrary(page);
  await page.locator("#box").evaluate((box) => {
    getComputedStyle(box).width;
    box.style.width = "100px";
    getComputedStyle(box).width;
    const transition = box.getAnimations()[0];
    transition.pause();
    transition.currentTime = 5000;
    const animation = box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 10000 });
    animation.pause();
    animation.currentTime = 5000;
  });
  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "60px", effects: [{ kind: "transition", name: "width", relevance: "direct" }],
  });
  expect(await inspect(page, "#box", "opacity")).toMatchObject({
    resolvedValue: "0.5", effects: [{ kind: "web-animation", properties: ["opacity"], relevance: "direct" }],
  });
});

test("reads cross-origin CSS when a CORS-enabled link permits it", async ({ page }) => {
  await page.route("https://app.test/", (route) => route.fulfill({
    contentType: "text/html",
    body: '<link rel="stylesheet" href="https://css.test/site.css" crossorigin="anonymous"><div id="box"></div>',
  }));
  await page.route("https://css.test/site.css", (route) => route.fulfill({
    contentType: "text/css",
    headers: { "Access-Control-Allow-Origin": "https://app.test" },
    body: "#box { width: 45px }",
  }));
  await page.goto("https://app.test/");
  await loadLibrary(page);
  expect(await inspect(page, "#box", "width")).toMatchObject({
    resolvedValue: "45px",
    cascade: { leadingAuthorDeclaration: { stylesheet: "https://css.test/site.css", value: "45px" } },
    limitations: [],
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
