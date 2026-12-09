import parse from "css-tree/selector-parser";
import type { CssNode, Selector, SelectorList } from "css-tree";
import type { Specificity } from "./types";

const zero: Specificity = [0, 0, 0];
const oneClass: Specificity = [0, 1, 0];
const byArgument = new Set(["is", "not", "has", "matches"]);
const unsupportedPseudo = new Set(["host", "host-context", "-moz-any", "-webkit-any"]);

export function compareSpecificity(a: Specificity, b: Specificity): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function branchText(selector: Selector, text: string): string {
  return text.slice(selector.loc!.start.offset, selector.loc!.end.offset);
}

function selectorListScore(list: SelectorList, text: string, canParse?: (selector: string) => boolean): Specificity | null {
  let best = zero;
  for (const selector of list.children) {
    if (selector.type !== "Selector") return null;
    if (canParse && !canParse(branchText(selector, text))) continue;
    const score = selectorScore(selector, text, canParse);
    if (!score) return null;
    if (compareSpecificity(score, best) > 0) best = score;
  }
  return best;
}

function selectorScore(selector: Selector, text: string, canParse?: (selector: string) => boolean): Specificity | null {
  const total: [number, number, number] = [0, 0, 0];
  for (const node of selector.children) {
    switch (node.type) {
      case "IdSelector": total[0]++; break;
      case "ClassSelector":
      case "AttributeSelector": total[1]++; break;
      case "TypeSelector": {
        if (node.name.split("|").pop() !== "*") total[2]++;
        break;
      }
      case "PseudoElementSelector": total[2]++; break;
      case "PseudoClassSelector": {
        const name = node.name.toLowerCase();
        if (name === "where") break;
        if (unsupportedPseudo.has(name) || name.includes("\\")) return null;
        const first = node.children?.first;
        let score: Specificity | null = oneClass;
        if (byArgument.has(name)) {
          score = first?.type === "SelectorList" ? selectorListScore(first, text, canParse) : null;
        } else if (name === "nth-child" || name === "nth-last-child") {
          if (first?.type !== "Nth") return null;
          const of = first.selector ? selectorListScore(first.selector, text, canParse) : zero;
          score = of && [of[0], 1 + of[1], of[2]];
        } else if (["before", "after", "first-line", "first-letter"].includes(name)) {
          score = [0, 0, 1];
        }
        if (!score) return null;
        total[0] += score[0];
        total[1] += score[1];
        total[2] += score[2];
        break;
      }
      case "Combinator": break;
      default: return null;
    }
  }
  return total;
}

function hasSelectorContext(node: CssNode, context: "scope" | "private"): boolean {
  switch (node.type) {
    case "Selector":
    case "SelectorList":
      return Array.from(node.children).some((child) => hasSelectorContext(child, context));
    case "Nth":
      return node.selector !== null && hasSelectorContext(node.selector, context);
    case "TypeSelector":
      return context === "private" && node.name.includes("|") && !node.name.startsWith("*|");
    case "AttributeSelector":
      return context === "private" && node.name.name.includes("|") && !node.name.name.startsWith("*|");
    case "PseudoClassSelector": {
      const name = node.name.toLowerCase();
      if (context === "scope" && name === "scope") return true;
      if (context === "private" && (name === "visited" || name.includes("\\"))) return true;
      return node.children !== null && Array.from(node.children).some((child) => hasSelectorContext(child, context));
    }
    default: return false;
  }
}

export function matchingSpecificity(element: Element, text: string, root: Document | ShadowRoot) {
  let best: Specificity | null = null;
  let matched = false;
  let incomplete = false;
  try {
    const list = parse(text, { context: "selectorList", positions: true }) as SelectorList;
    const canParse = (branch: string) => {
      try {
        element.matches(/^[>+~]/.test(branch) ? "* " + branch : branch);
        return true;
      } catch {
        return false;
      }
    };

    for (const branch of list.children) {
      if (branch.type !== "Selector") {
        incomplete = true;
        continue;
      }
      if (hasSelectorContext(branch, "private")) {
        incomplete = true;
        continue;
      }
      const selector = branchText(branch, text);
      const applies = hasSelectorContext(branch, "scope")
        ? Array.from(root.querySelectorAll(selector)).includes(element)
        : element.matches(selector);
      if (!applies) continue;
      matched = true;
      const score = selectorScore(branch, text, canParse);
      if (!score) incomplete = true;
      else if (!best || compareSpecificity(score, best) > 0) best = score;
    }
  } catch {
    incomplete = true;
    // Keep declaration evidence if the browser knows the selector grammar.
    try {
      matched = !/:scope\b|:visited\b/i.test(text) && element.matches(text);
    } catch {
      matched = false;
    }
  }
  return { matched, specificity: incomplete ? null : best, incomplete };
}

export function selectorSpecificity(text: string): Specificity | null {
  try {
    const selector = parse(text, { context: "selector", positions: true }) as Selector;
    return selectorScore(selector, text);
  } catch {
    return null;
  }
}
