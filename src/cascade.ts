import { compareSpecificity, simpleSpecificity } from "./specificity";
import type { Declaration, Limitation, Specificity } from "./types";

const physicalSizing = /^(?:(?:min|max)-)?(?:width|height)$/;
const logicalSizing = /^(?:(?:min|max)-)?(?:inline|block)-size$/;

function matchingSpecificity(element: Element, selector: string): Specificity | null {
  if (!/^[\w\s.*#>+~,-]+$/.test(selector)) return null;

  let best: Specificity | null = null;
  for (const part of selector.split(",")) {
    if (!element.matches(part)) continue;
    const score = simpleSpecificity(part);
    if (!score) return null;
    if (!best || compareSpecificity(score, best) > 0) best = score;
  }
  return best;
}

function compareAuthorDeclarations(a: Declaration, b: Declaration): number {
  return Number(a.important) - Number(b.important)
    || Number(a.source === "inline") - Number(b.source === "inline")
    || compareSpecificity(a.specificity ?? [0, 0, 0], b.specificity ?? [0, 0, 0])
    || a.order - b.order;
}

export function collectCascade(element: Element, property: string, computed: CSSStyleDeclaration, view: Window & typeof globalThis) {
  const declarations: Declaration[] = [];
  const limitations: Limitation[] = [];
  const reported = new Set<string>();
  const root = element.getRootNode() as Document | ShadowRoot;

  function flag(limitation: Limitation) {
    const key = JSON.stringify(limitation);
    if (reported.has(key)) return;
    reported.add(key);
    limitations.push(limitation);
  }

  function record(style: CSSStyleDeclaration, selector: string | null, stylesheet: string | null) {
    if (style.getPropertyValue("all") && !property.startsWith("--")
        && property !== "direction" && property !== "unicode-bidi") {
      flag({ code: "unsupported-rule", message: "A matching all declaration can reset this property." });
    }
    const aliases = physicalSizing.test(property) ? logicalSizing
      : logicalSizing.test(property) ? physicalSizing : null;
    if (aliases && Array.from(style).some((name) => aliases.test(name))) {
      flag({ code: "logical-sizing", message: "Physical and logical sizing declarations can overlap." });
    }

    const value = style.getPropertyValue(property).trim();
    if (!value && !(property.startsWith("--") && Array.from(style).includes(property))) return;
    const specificity = selector === null ? null : matchingSpecificity(element, selector);
    if (selector !== null && !specificity) {
      flag({ code: "unknown-specificity", message: "Specificity was unavailable for a matching selector." });
    }

    declarations.push({
      source: selector === null ? "inline" : "stylesheet",
      selector, stylesheet, value, specificity,
      important: style.getPropertyPriority(property) === "important",
      order: declarations.length,
    });
  }

  function visitRules(rules: CSSRuleList, source: string) {
    for (const rule of rules) {
      switch (rule.type) {
        case 1: {
          const styleRule = rule as CSSStyleRule & { cssRules?: CSSRuleList };
          if (styleRule.cssRules?.length) flagUnsupported("nested style", source);
          try {
            if (/:scope\b|:visited\b/i.test(styleRule.selectorText)) {
              flagUnsupported("scope or visited selector", source);
            } else if (element.matches(styleRule.selectorText)) {
              record(styleRule.style, styleRule.selectorText, source);
            }
          } catch {
            flagUnsupported("selector matching", source);
          }
          break;
        }
        case 3: {
          const imported = rule as CSSImportRule & { layerName?: string | null; supportsText?: string | null };
          if (imported.media.mediaText && !view.matchMedia(imported.media.mediaText).matches) break;
          if (imported.layerName != null || imported.supportsText != null) {
            flagUnsupported("conditional or layered import", source);
          } else if (imported.styleSheet) {
            visitSheet(imported.styleSheet);
          } else {
            flag({ code: "inaccessible-stylesheet", stylesheet: imported.href, message: "The imported stylesheet is unavailable." });
          }
          break;
        }
        case 4: {
          const media = rule as CSSMediaRule;
          if (view.matchMedia(media.conditionText).matches) visitRules(media.cssRules, source);
          break;
        }
        case 12: {
          const supports = rule as CSSSupportsRule;
          if (view.CSS.supports(supports.conditionText)) visitRules(supports.cssRules, source);
          break;
        }
        default:
          if ("cssRules" in rule && ![7, 16].includes(rule.type)) {
            flagUnsupported(rule.cssText.split("{", 1)[0].trim(), source);
          }
      }
    }
  }

  function flagUnsupported(rule: string, stylesheet: string) {
    flag({ code: "unsupported-rule", stylesheet, message: "Rule context skipped: " + rule + "." });
  }

  function visitSheet(sheet: CSSStyleSheet) {
    if (sheet.disabled || (sheet.media.mediaText && !view.matchMedia(sheet.media.mediaText).matches)) return;
    const source = sheet.href ?? "inline or adopted stylesheet";
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      flag({ code: "inaccessible-stylesheet", stylesheet: source, message: "The browser blocks access to this stylesheet's rules." });
      return;
    }
    visitRules(rules, source);
  }

  if (root.nodeType !== 9 || element.assignedSlot || element.shadowRoot) {
    flag({ code: "shadow-dom", message: "Host, slot and shadow-tree cascade sources may be missing." });
  }

  for (const sheet of root.styleSheets) visitSheet(sheet);
  for (const sheet of root.adoptedStyleSheets ?? []) visitSheet(sheet);

  const inline = (element as Element & { style?: CSSStyleDeclaration }).style;
  if (inline) record(inline, null, null);

  if (element.getAnimations?.().some((animation) => animation.playState !== "idle"
      && (animation.pending || animation.currentTime !== null))) {
    flag({ code: "animation", message: "An animation or transition may affect the resolved value." });
  }

  if (declarations.length && !property.startsWith("--") && !Array.from(computed).includes(property)) {
    flag({
      code: "unsupported-rule",
      message: "Cascade ranking requires an enumerated longhand. Shorthand values can combine multiple longhands.",
    });
  }

  const leadingAuthorDeclaration = limitations.length
    ? null
    : declarations.reduce<Declaration | null>((best, declaration) =>
      !best || compareAuthorDeclarations(declaration, best) > 0 ? declaration : best, null);

  return { declarations, leadingAuthorDeclaration, limitations };
}
