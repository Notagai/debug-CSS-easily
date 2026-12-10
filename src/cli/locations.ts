import { readFile } from "node:fs/promises";
import { relative } from "node:path";
import type { CssNode, Rule } from "css-tree";
import generate from "css-tree/generator";
import parseCss from "css-tree/parser";
import walk from "css-tree/walker";
import { parse, type DefaultTreeAdapterTypes } from "parse5";
import type { Declaration, Explanation } from "../types";

export type SourcePage = {
  file: string;
  localStylesheet(href: string): Promise<string | undefined>;
};

type RuleIndex = Map<string, Rule[]>;
type Element = DefaultTreeAdapterTypes.Element;

function parseRules(css: string): RuleIndex {
  const rules: RuleIndex = new Map();
  walk(parseCss(css, { positions: true }), {
    visit: "Rule",
    enter(rule) {
      if (rule.prelude.type !== "SelectorList") return;
      const selector = generate(rule.prelude);
      const matches = rules.get(selector);
      if (matches) matches.push(rule);
      else rules.set(selector, [rule]);
    },
  });
  return rules;
}

function matchingLines(nodes: CssNode[], property: string, declaration: Declaration) {
  const value = generate(parseCss(declaration.value, { context: "value" }));
  return nodes.flatMap((node) => {
    if (node.type !== "Declaration" || !node.loc || node.important !== declaration.important) return [];
    const name = property.startsWith("--") ? node.property : node.property.toLowerCase();
    return name === property && generate(node.value) === value ? [node.loc.start.line] : [];
  });
}

function rulesFor(index: RuleIndex, declaration: Declaration) {
  if (!declaration.selector) return [];
  const selector = generate(parseCss(declaration.selector, { context: "selectorList" }));
  return index.get(selector) ?? [];
}

function parseHtml(source: string) {
  const document = parse(source, { sourceCodeLocationInfo: true });
  const styles: { rules: RuleIndex; start: number }[] = [];
  const ids = new Map<string, Element[]>();
  function visit(node: DefaultTreeAdapterTypes.Node) {
    if ("tagName" in node) {
      const id = node.attrs.find((attribute) => attribute.name === "id")?.value;
      if (id) {
        const elements = ids.get(id);
        if (elements) elements.push(node);
        else ids.set(id, [node]);
      }
      const start = node.sourceCodeLocation?.startTag?.endLine;
      if (node.tagName === "style" && start !== undefined) {
        const css = node.childNodes.flatMap((child) => "value" in child ? [child.value] : []).join("");
        styles.push({ rules: parseRules(css), start });
      }
    }
    if ("childNodes" in node) for (const child of node.childNodes) visit(child);
  }
  visit(document);
  return { styles, ids };
}

export async function declarationLocations(cwd: string, page: SourcePage, result: Explanation) {
  const cssFiles = new Map<string, Promise<RuleIndex>>();
  const readCss = (file: string) => {
    let parsed = cssFiles.get(file);
    if (!parsed) {
      parsed = readFile(file, "utf8").then(parseRules);
      cssFiles.set(file, parsed);
    }
    return parsed;
  };
  let html: Promise<ReturnType<typeof parseHtml>> | undefined;
  const locations = new Map<number, string>();
  for (const declaration of result.cascade.declarations) {
    if (declaration.stylesheet && declaration.stylesheet !== "inline or adopted stylesheet") {
      const file = await page.localStylesheet(declaration.stylesheet).catch(() => undefined);
      if (!file) continue;
      const name = relative(cwd, file);
      locations.set(declaration.order, name);
      try {
        const rules = rulesFor(await readCss(file), declaration);
        const lines = rules.flatMap((rule) => matchingLines(rule.block.children.toArray(), result.property, declaration));
        if (lines.length === 1) locations.set(declaration.order, name + ":" + lines[0]);
        else if (rules.length === 1 && rules[0].loc && !lines.length) {
          locations.set(declaration.order, name + ":" + rules[0].loc.start.line + " (rule)");
        }
      } catch {
        // Keep the local filename when the source cannot be mapped precisely.
      }
      continue;
    }

    try {
      html ??= readFile(page.file, "utf8").then(parseHtml);
      const { styles, ids } = await html;
      const name = relative(cwd, page.file);
      if (declaration.source === "inline") {
        const elements = result.element.id ? ids.get(result.element.id) : undefined;
        const element = elements?.length === 1 ? elements[0] : undefined;
        const attr = element?.attrs.find((attribute) => attribute.name === "style");
        const line = element?.sourceCodeLocation?.attrs?.style?.startLine;
        if (element?.tagName !== result.element.tagName || !attr || !line) continue;
        const parsed = parseCss(attr.value, { context: "declarationList", positions: true });
        if (parsed.type === "DeclarationList" && matchingLines(parsed.children.toArray(), result.property, declaration).length) {
          locations.set(declaration.order, name + ":" + line + " (style attribute)");
        }
      } else {
        const lines = styles.flatMap(({ rules, start }) => rulesFor(rules, declaration).flatMap((rule) =>
          matchingLines(rule.block.children.toArray(), result.property, declaration).map((line) => start + line - 1)));
        if (lines.length === 1) locations.set(declaration.order, name + ":" + lines[0]);
      }
    } catch {
      // CSS created dynamically may have no location in the HTML file.
    }
  }
  return locations;
}
