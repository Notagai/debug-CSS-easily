import { describe, expect, it } from "vitest";
import { selectFindings, selectFixes } from "../src/cli/commands";
import { editDeclaration } from "../src/cli/fix";

describe("fix selection", () => {
  it("selects zero-based inclusive ranges and deduplicates overlapping IDs", () => {
    expect(selectFindings(["1", "5", "3-6", "0-8"], 7)).toEqual({
      ids: [1, 5, 3, 4, 6, 0, 2], outside: true,
    });
    expect(selectFindings(["all"], 2)).toEqual({ ids: [0, 1], outside: false });
    expect(() => selectFindings(["6-3"], 10)).toThrow("ascending");
  });

  it("defaults to dry and requires an explicit, unambiguous save flag", () => {
    expect(selectFixes(["0-1"], 2)).toEqual({ ids: [0, 1], outside: false, save: false });
    expect(selectFixes(["all", "--dry"], 2).save).toBe(false);
    expect(selectFixes(["all", "--yolo"], 2).save).toBe(true);
    expect(() => selectFixes(["0", "--dry", "--yolo"], 2)).toThrow("Choose one fix mode");
  });
});

describe("fix declaration", () => {
  it("replaces the value while preserving formatting and priority", () => {
    const source = "/* note */\r\n#message { color: red !important; padding: 2px; }";
    expect(editDeclaration(source, "#message", "color", "red", true, "blue")).toEqual({
      updated: source.replace("red", "blue"),
      line: 2,
      before: "color: red !important;",
      after: "color: blue !important;",
    });
  });

  it("skips ambiguous, stale, nested, or multi-declaration edits", () => {
    const sources = [
      "#message { color: red; color: red; }",
      "#message { color: orange; }",
      "@layer theme { #message { color: red; } }",
      "#message { color: red; } @media (width > 0px) { #message { color: red; } }",
    ];
    for (const source of sources) {
      expect(editDeclaration(source, "#message", "color", "red", false, "blue")).toBeUndefined();
    }
    expect(editDeclaration("#message { color: red; }", "#message", "color", "red", false, "blue; display:none"))
      .toBeUndefined();
  });
});
