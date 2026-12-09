import type { AnimationEvidence, Declaration, Diagnostic } from "./types";

const metadata = new Set(["offset", "computedOffset", "easing", "composite"]);

function cssName(key: string): string {
  if (key.startsWith("--")) return key;
  if (key === "cssFloat") return "float";
  if (key === "cssOffset") return "offset";
  return key.replace(/^[Ww]ebkit(?=[A-Z])/, "-webkit")
    .replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}

export function inspectAnimations(
  element: Element, property: string, declarations: Declaration[],
): AnimationEvidence[] {
  const relevant: AnimationEvidence[] = [];
  const animations = element.getAnimations?.() ?? [];
  if (!animations.length) return relevant;
  const scratch = element.ownerDocument.createElement("span").style;

  for (const animation of animations) {
    const effect = animation.effect;
    if (!effect || !("getKeyframes" in effect) || animation.playState === "idle") continue;
    const keyframes = effect as KeyframeEffect;
    if (keyframes.target !== element || keyframes.pseudoElement) continue;
    const progress = keyframes.getComputedTiming().progress ?? null;
    if (progress === null && !animation.pending) continue;

    const transition = "transitionProperty" in animation ? (animation as CSSTransition).transitionProperty : null;
    const name = "animationName" in animation ? (animation as CSSAnimation).animationName : null;
    const properties = new Set(
      keyframes.getKeyframes().flatMap((frame) => Object.keys(frame))
        .filter((key) => !metadata.has(key)).map(cssName),
    );
    if (transition) properties.add(transition);

    let affectsProperty = properties.has(property);
    let mayAffectProperty = false;
    for (const name of properties) {
      if (name.startsWith("--")) {
        mayAffectProperty ||= declarations.some((rule) => rule.value.includes("var("));
      } else if (!affectsProperty) {
        scratch.cssText = "";
        scratch.setProperty(name, "initial");
        affectsProperty = Boolean(scratch.getPropertyValue(property));
      }
    }

    if (affectsProperty || mayAffectProperty) {
      relevant.push({
        kind: transition ? "transition" : name ? "css-animation" : "web-animation",
        name: transition ?? name ?? (animation.id || null),
        playState: animation.playState,
        progress,
        properties: [...properties].sort(),
        relevance: affectsProperty ? "direct" : "possible",
      });
    }
  }
  return relevant;
}

export function animationDiagnostics(effects: AnimationEvidence[], property: string): Diagnostic[] {
  return effects.map((effect) => ({
    code: "animation-effect",
    confidence: effect.relevance === "direct" && effect.progress !== null ? "observed" : "possible",
    message: effect.relevance === "direct"
      ? "An animation or transition includes " + property + " in its effect."
      : "An animated custom property may affect this property's value.",
    evidence: [
      { subject: "element", field: "animation", value: effect.name ?? effect.kind },
      { subject: "element", field: "playState", value: effect.playState },
      { subject: "element", field: "animated properties", value: effect.properties.join(", ") },
    ],
    suggestedFixes: ["Inspect the element after the effect finishes, or temporarily disable the effect in DevTools to compare values."],
  }));
}
