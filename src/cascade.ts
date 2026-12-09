import { compareLayerOrder, Layers } from "./layers";
import { compareSpecificity, matchingSpecificity } from "./specificity";
import type { Declaration, Limitation, Specificity } from "./types";

const physicalSizing = /^(?:(?:min|max)-)?(?:width|height)$/;
const logicalSizing = /^(?:(?:min|max)-)?(?:inline|block)-size$/;
type Layer = ReturnType<Layers["register"]>;

export function collectCascade(element: Element, property: string, computed: CSSStyleDeclaration, view: Window & typeof globalThis) {
  const declarations: Declaration[] = [];
  const limitations: Limitation[] = [];
  const reported = new Set<string>();
  const layerRanks: number[][] = [];
  const layers = new Layers();
  const root = element.getRootNode() as Document | ShadowRoot;

  function flag(limitation: Limitation) {
    const key = JSON.stringify(limitation);
    if (reported.has(key)) return;
    reported.add(key);
    limitations.push(limitation);
  }

  function compareAuthorDeclarations(a: Declaration, b: Declaration): number {
    return Number(a.important) - Number(b.important)
      || Number(a.source === "inline") - Number(b.source === "inline")
      || (a.important ? -1 : 1) * compareLayerOrder(layerRanks[a.order], layerRanks[b.order])
      || compareSpecificity(a.specificity ?? [0, 0, 0], b.specificity ?? [0, 0, 0])
      || a.order - b.order;
  }

  function record(style: CSSStyleDeclaration, selector: string | null, stylesheet: string | null, layer?: Layer) {
    const value = style.getPropertyValue(property).trim();
    const hasValue = value !== "" || (property.startsWith("--") && Array.from(style).includes(property));
    const resetsProperty = Boolean(style.getPropertyValue("all")) && !property.startsWith("--")
      && property !== "direction" && property !== "unicode-bidi";
    const aliases = physicalSizing.test(property) ? logicalSizing
      : logicalSizing.test(property) ? physicalSizing : null;
    const hasAlias = Boolean(aliases && Array.from(style).some((name) => aliases.test(name)));
    if (!hasValue && !resetsProperty && !hasAlias) return;

    let specificity: Specificity | null = null;
    if (selector !== null) {
      const match = matchingSpecificity(element, selector, root);
      if (match.incomplete) {
        flag({
          code: "unknown-specificity", stylesheet: stylesheet ?? undefined,
          message: "Selector matching or specificity is incomplete for " + selector + ".",
        });
      }
      if (!match.matched) return;
      specificity = match.specificity;
    }

    if (resetsProperty) flag({ code: "unsupported-rule", message: "A matching all declaration can reset this property." });
    if (hasAlias) flag({ code: "logical-sizing", message: "Physical and logical sizing declarations can overlap." });
    if (!hasValue) return;

    const { path, ranks } = layers.describe(layer);
    layerRanks.push(ranks);
    declarations.push({
      source: selector === null ? "inline" : "stylesheet",
      selector, stylesheet, value, specificity, layer: path,
      important: style.getPropertyPriority(property) === "important",
      order: declarations.length,
    });
  }

  function registerLayer(name: string, source: string, parent?: Layer) {
    if (name.includes("\\")) flagUnsupported("escaped layer name", source);
    return layers.register(name, parent);
  }

  function visitRules(rules: CSSRuleList, source: string, layer?: Layer) {
    for (const rule of rules) {
      if ("nameList" in rule && rule.cssText.startsWith("@layer")) {
        for (const name of (rule as CSSLayerStatementRule).nameList) registerLayer(name, source, layer);
        continue;
      }
      if ("name" in rule && "cssRules" in rule && rule.cssText.startsWith("@layer")) {
        const block = rule as CSSLayerBlockRule;
        visitRules(block.cssRules, source, registerLayer(block.name, source, layer));
        continue;
      }

      switch (rule.type) {
        case 1: {
          const styleRule = rule as CSSStyleRule & { cssRules?: CSSRuleList };
          if (styleRule.cssRules?.length) flagUnsupported("nested style", source);
          record(styleRule.style, styleRule.selectorText, source, layer);
          break;
        }
        case 3: {
          const imported = rule as CSSImportRule;
          if (imported.media.mediaText && !view.matchMedia(imported.media.mediaText).matches) break;
          const condition = imported.supportsText;
          if (condition && !view.CSS.supports(condition) && !view.CSS.supports("(" + condition + ")")) break;
          const importLayer = imported.layerName == null ? layer : registerLayer(imported.layerName, source, layer);
          if (imported.styleSheet) {
            visitSheet(imported.styleSheet, importLayer);
          } else {
            flag({ code: "inaccessible-stylesheet", stylesheet: imported.href, message: "The imported stylesheet is unavailable." });
          }
          break;
        }
        case 4: {
          const media = rule as CSSMediaRule;
          if (view.matchMedia(media.conditionText).matches) visitRules(media.cssRules, source, layer);
          break;
        }
        case 10: flagUnsupported("stylesheet namespace", source); break;
        case 12: {
          const supports = rule as CSSSupportsRule;
          if (view.CSS.supports(supports.conditionText)) visitRules(supports.cssRules, source, layer);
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

  function visitSheet(sheet: CSSStyleSheet, layer?: Layer) {
    if (sheet.disabled || (sheet.media.mediaText && !view.matchMedia(sheet.media.mediaText).matches)) return;
    const source = sheet.href ?? "inline or adopted stylesheet";
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      flag({
        code: "inaccessible-stylesheet", stylesheet: source,
        message: "The stylesheet may be applied, but the browser did not expose its rules.",
        suggestedFixes: ["For a stylesheet you control, serve it from the same origin or use a CORS-enabled stylesheet link."],
      });
      return;
    }
    visitRules(rules, source, layer);
  }

  if (root.nodeType !== 9 || element.assignedSlot || element.shadowRoot) {
    flag({ code: "shadow-dom", message: "Host, slot and shadow-tree cascade sources may be missing." });
  }

  for (const sheet of root.styleSheets) visitSheet(sheet);
  for (const sheet of root.adoptedStyleSheets ?? []) visitSheet(sheet);

  const inline = (element as Element & { style?: CSSStyleDeclaration }).style;
  if (inline) record(inline, null, null);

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
