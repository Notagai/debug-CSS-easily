import { randomUUID } from "node:crypto";
import { chmod, open, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Declaration, Rule } from "css-tree";
import generate from "css-tree/generator";
import parse from "css-tree/parser";
import walk from "css-tree/walker";

function parseStrict(css: string, context: "stylesheet" | "selectorList" | "value" | "declarationList", positions = false) {
  return parse(css, {
    context,
    positions,
    onParseError(error) { throw error; },
  });
}

export function editDeclaration(source: string, selector: string, property: string,
  currentValue: string, important: boolean, expected: string) {
  // Refuse encodings or syntax for which source offsets cannot be used reliably.
  if (source.includes("\uFFFD") || source.startsWith("\uFEFF")) return;
  const rules: Rule[] = [];
  try {
    const stylesheet = parseStrict(source, "stylesheet", true);
    if (stylesheet.type !== "StyleSheet") return;
    const key = generate(parseStrict(selector, "selectorList"));
    walk(stylesheet, {
      visit: "Rule",
      enter(rule) {
        if (rule.prelude.type === "SelectorList" && generate(rule.prelude) === key) rules.push(rule);
      },
    });
    if (rules.length !== 1 || !stylesheet.children.toArray().includes(rules[0])) return;

    const propertyKey = property.startsWith("--") ? property : property.toLowerCase();
    const declarations = rules[0].block.children.toArray().filter((node): node is Declaration =>
      node.type === "Declaration" && (property.startsWith("--") ? node.property : node.property.toLowerCase()) === propertyKey);
    if (declarations.length !== 1) return;
    const declaration = declarations[0];
    if (!declaration.loc || declaration.value.type !== "Value" || !declaration.value.loc
      || declaration.important !== important
      || generate(declaration.value) !== generate(parseStrict(currentValue, "value"))) return;

    const replacement = parseStrict(property + ":" + expected, "declarationList");
    if (replacement.type !== "DeclarationList") return;
    const items = replacement.children.toArray();
    if (items.length !== 1 || items[0].type !== "Declaration" || items[0].important) return;
    const { start, end } = declaration.value.loc;
    const originalValue = source.slice(start.offset, end.offset);
    if (originalValue.includes("/*")) return;
    const contentEnd = start.offset + originalValue.replace(/[ \t\r\n\f]+$/, "").length;
    const declarationStart = declaration.loc.start;
    const declarationEnd = declaration.loc.end.offset;
    const snippetEnd = source[declarationEnd] === ";" ? declarationEnd + 1 : declarationEnd;
    return {
      updated: source.slice(0, start.offset) + expected + source.slice(contentEnd),
      line: declarationStart.line,
      before: source.slice(declarationStart.offset, snippetEnd),
      after: source.slice(declarationStart.offset, start.offset) + expected + source.slice(contentEnd, snippetEnd),
    };
  } catch {
    return;
  }
}

export async function writeVerifiedEdit(file: string, original: Buffer, updated: string) {
  const temp = join(dirname(file), ".stylehelper-" + randomUUID() + ".tmp");
  const { mode } = await stat(file);
  const handle = await open(temp, "wx", mode & 0o777);
  try {
    try {
      await handle.writeFile(updated);
    } finally {
      await handle.close();
    }
    await chmod(temp, mode & 0o777);
    if (!(await readFile(file)).equals(original)) return false;
    await rename(temp, file);
    return true;
  } finally {
    await rm(temp, { force: true });
  }
}
