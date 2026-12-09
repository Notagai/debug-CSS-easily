import { describe, expect, it } from "vitest";
import { explain } from "../src/index";
import { compareSpecificity, simpleSpecificity } from "../src/specificity";

describe("simple selector specificity", () => {
  it("counts IDs, classes and types across combinators", () => {
    expect(simpleSpecificity("section.panel > #item.active + span")).toEqual([1, 2, 2]);
    expect(simpleSpecificity("*.row ~ p")).toEqual([0, 1, 1]);
  });

  it("leaves unsupported selectors unranked", () => {
    for (const selector of [":is(.item, #item)", '[title="a"]', ".a\\:b", "svg|rect", "#a, .b"]) {
      expect(simpleSpecificity(selector)).toBeNull();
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
