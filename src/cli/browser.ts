import { explain } from "../index";
import type { Explanation } from "../types";

export interface Finding {
  selector: string;
  result: Explanation;
  reasons: string[];
  expected?: string;
}

export interface Expectation {
  selector: string;
  property: string;
  value: string;
}

const properties = [
  "color", "background-color", "font-family", "font-size", "font-weight", "line-height",
  "text-align", "display", "position", "visibility", "opacity", "width", "height",
  "min-width", "max-width", "min-height", "max-height", "box-sizing", "flex-basis",
  "flex-grow", "flex-shrink", "overflow-x", "overflow-y",
];

const sizeWarnings = new Set([
  "inline-sizing", "min-size-boundary", "max-size-boundary", "content-box-sizing", "flex-auto-minimum",
]);

function selectorFor(element: Element): string {
  const tag = CSS.escape(element.localName);
  if (element.id) {
    const id = "#" + CSS.escape(element.id);
    if (document.querySelectorAll(id).length === 1) return id;
  }
  const classes = Array.from(element.classList, (name) => "." + CSS.escape(name)).join("");
  if (document.querySelectorAll(tag + classes).length === 1) return tag + classes;
  const parent = element.parentElement;
  if (!parent) return ":root";
  const index = Array.from(parent.children).indexOf(element) + 1;
  return selectorFor(parent) + " > :nth-child(" + index + ")";
}

export function scan(expectations: Expectation[] = []) {
  const findings: Finding[] = [];
  const limitations = new Set<string>();
  const deadline = performance.now() + 2500;
  const body = document.body;
  if (!body) return { findings, limitations: [], inspected: 0, partial: false };
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_ELEMENT);
  let inspected = 0;
  let partial = false;

  elements: for (let element: Element | null = body; element; element = walker.nextNode() as Element | null) {
    if (inspected >= 150 || performance.now() > deadline || findings.length >= 100) {
      partial = true;
      break;
    }
    if (!element.getClientRects().length) continue;
    inspected++;
    let selector: string | undefined;
    for (const property of properties) {
      if (performance.now() > deadline || findings.length >= 100) {
        partial = true;
        break elements;
      }
      const result = explain(element, property);
      if (!result.ok) continue;
      for (const limitation of result.limitations) {
        if (limitation.code !== "no-layout-box") limitations.add(limitation.message);
      }
      const reasons: string[] = [];
      const values = new Set(result.cascade.declarations.map(({ value }) => value.trim()));
      if (values.size > 1) {
        reasons.push(result.cascade.leadingAuthorDeclaration
          ? "Competing author values" : "Competing author values (ranking incomplete)");
      }
      for (const diagnostic of result.diagnostics) {
        const sizing = (property === "width" || property === "height")
          && result.cascade.declarations.length > 0 && sizeWarnings.has(diagnostic.code);
        const overflow = property.startsWith("overflow-")
          && (diagnostic.code === "content-overflow" || diagnostic.code === "ancestor-clipping");
        if (sizing || overflow) reasons.push(diagnostic.message);
      }
      if (reasons.length) {
        selector ??= selectorFor(element);
        findings.push({ selector, result, reasons });
      }
    }
  }
  const checks = new Map<string, { selector: string; result: Explanation; value: string; matches: boolean }>();
  for (const { selector, property, value } of expectations) {
    const check = analyze(selector, property, value);
    if (!check.result.ok || !check.valid || !check.canonical) continue;
    checks.set(JSON.stringify([check.canonical, check.result.property]),
      { selector: check.canonical, result: check.result, value, matches: check.matches === true });
  }
  for (const check of checks.values()) {
    if (check.matches) continue;
    const reason = "Expected " + check.value;
    const existing = findings.find(({ selector, result }) =>
      selector === check.selector && result.property === check.result.property);
    if (existing) {
      existing.reasons.unshift(reason);
      existing.expected = check.value;
    } else findings.push({ selector: check.selector, result: check.result, reasons: [reason], expected: check.value });
  }
  return { findings, limitations: [...limitations], inspected, partial };
}

// Canvas serializes equivalent absolute colors without changing styles on the page.
function absoluteColor(value: string): string | undefined {
  if (!/^(?:#[0-9a-f]+|[a-z]+|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]+\))$/i.test(value)
    || /^(?:currentcolor|inherit|initial|unset|revert)$/i.test(value)
    || !CSS.supports("color", value)) return;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return;
  context.fillStyle = "#000001";
  context.fillStyle = value;
  const first = context.fillStyle;
  context.fillStyle = "#000002";
  context.fillStyle = value;
  if (first === context.fillStyle) return first;
}

export function analyze(selector: string, property: string, expected?: string) {
  const result = explain(selector, property);
  if (!result.ok || expected === undefined) return { result };
  if (!CSS.supports(result.property, expected)) return { result, valid: false };
  const target = document.querySelector(selector)!;
  const leading = result.cascade.leadingAuthorDeclaration;
  const idRule = target.id ? "#" + CSS.escape(target.id) : undefined;
  const isolatedRule = leading?.selector === idRule && !!idRule && document.querySelectorAll(idRule).length === 1;
  const actual = result.resolvedValue.trim();
  let matches = actual === expected.trim();
  if (!matches && !result.property.startsWith("--") && /(?:^|-)color$|^(?:fill|stroke)$/.test(result.property)) {
    const color = absoluteColor(expected.trim());
    matches = color !== undefined && color === absoluteColor(actual);
  }
  return { result, valid: true, matches, canonical: selectorFor(target), isolatedRule };
}
