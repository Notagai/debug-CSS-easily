import { animationDiagnostics, inspectAnimations } from "./animations";
import { collectCascade } from "./cascade";
import { inspectLayout } from "./layout";
import type { Diagnostic, ExplainResult } from "./types";

export type {
  AnimationEvidence, Declaration, Diagnostic, Evidence, ExplainError, Explanation, ExplainResult, Limitation, Specificity,
} from "./types";

const inheritedProperties = new Set([
  "color", "cursor", "direction", "font-family", "font-size", "font-style", "font-weight",
  "letter-spacing", "line-height", "list-style-type", "text-align", "text-indent",
  "text-transform", "visibility", "white-space", "word-spacing", "writing-mode",
]);

/** Inspect the first matching element in the current document, or the supplied element. */
export function explain(target: string | Element, property: string): ExplainResult {
  let element: Element | null;
  if (typeof target === "string") {
    if (typeof document === "undefined") {
      return { ok: false, code: "no-document", message: "A selector requires a browser document." };
    }
    try {
      element = document.querySelector(target);
    } catch {
      return { ok: false, code: "invalid-selector", message: "The selector is invalid." };
    }
    if (!element) return { ok: false, code: "no-match", message: "No element matches the selector." };
  } else {
    element = target;
  }

  // Use the element's realm so Elements from same-origin iframes work.
  const view = element?.ownerDocument?.defaultView;
  if (element?.nodeType !== 1 || typeof element.matches !== "function"
      || (view && !(element instanceof view.Element))) {
    return { ok: false, code: "invalid-element", message: "Pass a CSS selector or DOM Element." };
  }
  if (!element.isConnected || !view) {
    return { ok: false, code: "detached-element", message: "The element needs a live document for style inspection." };
  }

  const input = typeof property === "string" ? property.trim() : "";
  const name = input.startsWith("--") ? input : input.toLowerCase();
  if (!/^(?:--[^\s:;{}]+|-?[a-z][a-z0-9-]*)$/.test(name) || !view.CSS.supports(name, "initial")) {
    return { ok: false, code: "invalid-property", message: "Pass a supported CSS property in CSS notation, such as font-size." };
  }

  const style = view.getComputedStyle(element);
  const resolvedValue = style.getPropertyValue(name);
  const parent = element.assignedSlot ?? element.parentElement;
  const parentStyle = parent ? view.getComputedStyle(parent) : null;
  const { limitations, ...cascade } = collectCascade(element, name, style, view);
  const layout = inspectLayout(element, name, style, parent, parentStyle, view);
  const effects = inspectAnimations(element, name, cascade.declarations);
  const diagnostics: Diagnostic[] = [...layout.diagnostics, ...animationDiagnostics(effects, name)];
  const leading = cascade.leadingAuthorDeclaration;

  if (leading && cascade.declarations.length > 1) {
    const label = leading.selector ?? "inline style";
    const hasLayerConflict = leading.source === "stylesheet" && cascade.declarations.some((rule) =>
      rule.source === "stylesheet" && rule.important === leading.important
      && JSON.stringify(rule.layer) !== JSON.stringify(leading.layer));
    const suggestedFix = hasLayerConflict
      ? "Check the declared layer order. Later layers win for normal rules, and earlier layers win for !important rules."
      : "If another declaration should take effect, check importance, inline styles, selector specificity and source order.";
    diagnostics.push({
      code: "author-cascade", confidence: "observed",
      message: label + " ranks first among the inspected author declarations.",
      evidence: cascade.declarations.map((declaration) => ({
        subject: "element", field: (declaration.selector ?? "inline style")
          + (declaration.layer.length ? " in @layer " + declaration.layer.join(".") : ""),
        value: declaration.value + (declaration.important ? " !important" : ""),
      })),
      suggestedFixes: [suggestedFix],
    });
  }

  const inheritedByDefault = inheritedProperties.has(name) || name.startsWith("--");
  const inherits = leading?.value === "inherit" || (inheritedByDefault
    && (!cascade.declarations.length || leading?.value === "unset"));
  if (parentStyle && resolvedValue && inherits && !limitations.length && !effects.length
      && parentStyle.getPropertyValue(name) === resolvedValue) {
    diagnostics.push({
      code: "possible-inheritance", confidence: "possible",
      message: "The element and its parent resolve to the same value, consistent with inheritance.",
      evidence: [
        { subject: "element", field: name, value: resolvedValue },
        { subject: "parent", field: name, value: parentStyle.getPropertyValue(name) },
      ],
      suggestedFixes: ["Set the property on the element to give it a local value, or update the ancestor if descendants should share it."],
    });
  }

  return {
    ok: true,
    property: name,
    element: { tagName: element.localName, id: element.id || null },
    resolvedValue,
    cascade,
    effects,
    diagnostics,
    limitations: [...limitations, ...layout.limitations],
  };
}
