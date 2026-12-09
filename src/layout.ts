import type { Diagnostic, Limitation } from "./types";

const sizing = /^(?:(?:min|max)-)?(width|height|inline-size|block-size)$/;
const flexProperty = /^(?:flex(?:-basis|-grow|-shrink|-direction|-wrap|-flow)?|order|align-(?:items|self|content)|justify-content|(?:row-|column-)?gap)$/;
const clipping = new Set(["hidden", "clip"]);
const flexDisplays = new Set(["flex", "inline-flex"]);
const zero = /^0(?:px)?$/;

export function inspectLayout(
  element: Element,
  property: string,
  style: CSSStyleDeclaration,
  parent: Element | null,
  parentStyle: CSSStyleDeclaration | null,
  view: Window,
): { diagnostics: Diagnostic[]; limitations: Limitation[] } {
  const diagnostics: Diagnostic[] = [];
  const limitations: Limitation[] = [];
  const dimension = sizing.exec(property)?.[1];
  if (!dimension && !flexProperty.test(property) && !/^(?:overflow(?:-[xy])?|text-overflow)$/.test(property)) {
    return { diagnostics, limitations };
  }

  if (!element.getClientRects().length || style.display === "contents") {
    limitations.push({ code: "no-layout-box", message: "The element has no measurable layout box." });
    return { diagnostics, limitations };
  }

  const horizontalWriting = style.writingMode === "horizontal-tb";
  const axis = dimension === "height" || (dimension === "block-size" && horizontalWriting)
    || (dimension === "inline-size" && !horizontalWriting) ? "y" : "x";
  const physical = axis === "x" ? "width" : "height";

  if (dimension && style.display === "inline" && element.namespaceURI === "http://www.w3.org/1999/xhtml"
      && !element.matches("img, video, audio, canvas, iframe, embed, object, input, select, textarea, button, meter, progress")) {
    diagnostics.push({
      code: "inline-sizing", confidence: "possible",
      message: "Width and height do not size an ordinary non-replaced inline box.",
      evidence: [{ subject: "element", field: "display", value: style.display }],
      suggestedFixes: ["Try display: inline-block if the element needs its own dimensions."],
    });
  }

  if (dimension) {
    const used = style.getPropertyValue(physical);
    for (const boundary of ["min", "max"]) {
      const limitProperty = boundary + "-" + physical;
      const limit = style.getPropertyValue(limitProperty);
      if (!/^-?\d+(\.\d+)?px$/.test(limit) || !used.endsWith("px")
          || Math.abs(Number.parseFloat(used) - Number.parseFloat(limit)) > 0.02) continue;
      diagnostics.push({
        code: boundary + "-size-boundary", confidence: "possible",
        message: "The resolved size equals its " + limitProperty + " and may be constrained by it.",
        evidence: [{ subject: "element", field: physical, value: used }, { subject: "element", field: limitProperty, value: limit }],
        suggestedFixes: ["Check whether changing " + limitProperty + " lets the element reach the intended size."],
      });
    }

    const face = axis === "x" ? ["left", "right"] : ["top", "bottom"];
    const insets = face.flatMap((side) => ["padding-" + side, "border-" + side + "-width"])
      .map((field) => ({ subject: "element" as const, field, value: style.getPropertyValue(field) }))
      .filter(({ value }) => Number.parseFloat(value) > 0);
    if (style.boxSizing === "content-box" && insets.length) {
      diagnostics.push({
        code: "content-box-sizing", confidence: "observed",
        message: "With content-box, padding and borders are added outside the content size.",
        evidence: [{ subject: "element", field: "box-sizing", value: style.boxSizing }, ...insets],
        suggestedFixes: ["Use box-sizing: border-box if the size should include padding and borders."],
      });
    }
  }

  if (parent && parentStyle && flexDisplays.has(parentStyle.display) && !/^(absolute|fixed)$/.test(style.position)) {
    const parentHorizontal = parentStyle.writingMode === "horizontal-tb";
    const mainAxis = parentStyle.flexDirection.startsWith("row") === parentHorizontal ? "x" : "y";
    if ((dimension && axis === mainAxis) || /^(?:flex(?:-basis|-grow|-shrink)?)$/.test(property)) {
      const evidence = [
        { subject: "parent" as const, field: "display", value: parentStyle.display },
        { subject: "parent" as const, field: "flex-direction", value: parentStyle.flexDirection },
        ...["flex-basis", "flex-grow", "flex-shrink"].map((field) =>
          ({ subject: "element" as const, field, value: style.getPropertyValue(field) })),
      ];
      const suggestions = [];
      if (style.flexBasis !== "auto") suggestions.push("Try flex-basis: auto to use the item's main size as its initial basis.");
      if (!zero.test(style.flexShrink)) suggestions.push("Try flex-shrink: 0 if the item must keep its size when space runs short.");
      if (!zero.test(style.flexGrow)) suggestions.push("Try flex-grow: 0 if the item should keep its basis when extra space is available.");
      diagnostics.push({
        code: "flex-main-size", confidence: "possible",
        message: "The flex container can size this item using its basis and available space on the main axis.",
        evidence, suggestedFixes: suggestions,
      });
      const minimum = mainAxis === "x" ? "min-width" : "min-height";
      const overflow = mainAxis === "x" ? style.overflowX : style.overflowY;
      if (style.getPropertyValue(minimum) === "auto" && (overflow === "visible" || overflow === "clip")) {
        diagnostics.push({
          code: "flex-auto-minimum", confidence: "possible",
          message: "The item's automatic minimum size can keep it from shrinking below its content.",
          evidence: [...evidence, { subject: "element", field: minimum, value: "auto" }],
          suggestedFixes: ["Try " + minimum + ": 0 on the flex item if it should shrink below its content size."],
        });
      }
    }
  }

  const axes = dimension ? [axis] : property === "overflow-x" || property === "text-overflow" ? ["x"]
    : property === "overflow-y" ? ["y"] : ["x", "y"];
  for (const candidate of axes) {
    const horizontal = candidate === "x";
    const suffix = horizontal ? "Width" : "Height";
    const overflow = "overflow-" + candidate;
    const value = style.getPropertyValue(overflow);
    const scroll = horizontal ? element.scrollWidth : element.scrollHeight;
    const client = horizontal ? element.clientWidth : element.clientHeight;
    if ((client || scroll) && scroll > client) {
      diagnostics.push({
        code: "content-overflow", confidence: "observed",
        message: clipping.has(value) ? "Content extends past the element's client area and the axis clips overflow."
          : "Content extends past the element's client area on this axis.",
        evidence: [
          { subject: "element", field: "scroll" + suffix, value: scroll },
          { subject: "element", field: "client" + suffix, value: client },
          { subject: "element", field: overflow, value },
        ],
        suggestedFixes: ["Check oversized descendants and unbreakable content.", "Use overflow: auto if the element should scroll."],
      });
    }

    const bounds = element.getBoundingClientRect();
    for (let ancestor = parent; ancestor; ancestor = ancestor.parentElement) {
      const ancestorStyle = view.getComputedStyle(ancestor);
      const overflowValue = ancestorStyle.getPropertyValue(overflow);
      if (!clipping.has(overflowValue) || !ancestor.getClientRects().length
          || ancestor === element.ownerDocument.documentElement || ancestor === element.ownerDocument.body) continue;
      const box = ancestor.getBoundingClientRect();
      const start = horizontal ? box.left + ancestor.clientLeft : box.top + ancestor.clientTop;
      const end = start + (horizontal ? ancestor.clientWidth : ancestor.clientHeight);
      if ((horizontal ? bounds.left : bounds.top) >= start - 1
          && (horizontal ? bounds.right : bounds.bottom) <= end + 1) continue;
      diagnostics.push({
        code: "ancestor-clipping", confidence: "possible",
        message: "The element's bounds extend past an ancestor with clipping overflow.",
        evidence: [
          { subject: "ancestor", field: "element", value: ancestor.id ? "#" + ancestor.id : ancestor.localName },
          { subject: "ancestor", field: overflow, value: overflowValue },
        ],
        suggestedFixes: ["Check the ancestor's size and overflow settings if the element should be fully visible."],
      });
      break;
    }
  }

  return { diagnostics, limitations };
}
