import { describe, expect, it } from "vitest";
import { explain } from "../src/index";
import { compareSpecificity, selectorSpecificity } from "../src/specificity";

describe("selector specificity", () => {
  it("counts IDs, classes and types across combinators", () => {
    expect(selectorSpecificity("section.panel > #item.active + span")).toEqual([1, 2, 2]);
    expect(selectorSpecificity("*.row ~ p")).toEqual([0, 1, 1]);
  });

  it("counts attributes, escaped names and pseudo-elements", () => {
    expect(selectorSpecificity(String.raw`#a\:b[title="a,b"]::before`)).toEqual([1, 1, 1]);
  });

  it("applies functional pseudo-class specificity rules", () => {
    expect(selectorSpecificity(":is(.x, #a):where(#a):not(div):has(> p.ok)")).toEqual([1, 1, 2]);
    expect(selectorSpecificity("li:nth-child(2n of #a, .b)")).toEqual([1, 1, 1]);
    expect(selectorSpecificity(":lang(en, fr)")).toEqual([0, 1, 0]);
  });

  it("leaves unsupported selector forms unranked", () => {
    for (const selector of ["& > p", "#a, .b", ":host(.thing)"]) {
      expect(selectorSpecificity(selector)).toBeNull();
    }
  });

  it("compares specificity lexicographically", () => {
    expect(compareSpecificity([1, 0, 0], [0, 100, 100])).toBeGreaterThan(0);
    expect(compareSpecificity([0, 2, 0], [0, 2, 1])).toBeLessThan(0);
    expect(compareSpecificity([2, 1, 0], [2, 1, 0])).toBe(0);
  });
});

it("returns a structured error for selectors outside a browser", () => {
  expect(explain("#missing", "width")).toMatchObject({ ok: false, code: "no-document" });
});
