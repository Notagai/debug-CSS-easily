import type { Specificity } from "./types";

const identifier = "[a-zA-Z_][a-zA-Z0-9_-]*";
const compound = new RegExp(
  "^(?:(" + identifier + ")|\\*)?((?:[.#]" + identifier + ")*)$",
);

export function compareSpecificity(a: Specificity, b: Specificity): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// Leave functional selectors, escapes, attributes and namespaces to the browser.
export function simpleSpecificity(selector: string): Specificity | null {
  const parts = selector.trim().replace(/\s*([>+~])\s*/g, " ").split(/\s+/);
  let ids = 0;
  let classes = 0;
  let types = 0;
  for (const part of parts) {
    const match = compound.exec(part);
    if (!match || !part) return null;
    if (match[1]) types++;
    ids += (match[2].match(/#/g) ?? []).length;
    classes += (match[2].match(/\./g) ?? []).length;
  }
  return [ids, classes, types];
}
