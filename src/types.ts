export type Specificity = readonly [ids: number, classes: number, types: number];

export interface Declaration {
  source: "inline" | "stylesheet";
  stylesheet: string | null;
  selector: string | null;
  value: string;
  important: boolean;
  specificity: Specificity | null;
  order: number;
  layer: string[];
}

export interface Limitation {
  code: "inaccessible-stylesheet" | "unsupported-rule" | "unknown-specificity"
    | "shadow-dom" | "animation" | "logical-sizing" | "no-layout-box";
  message: string;
  stylesheet?: string;
  suggestedFixes?: string[];
}

export interface Evidence {
  subject: "element" | "parent" | "ancestor";
  field: string;
  value: string | number;
}

export interface Diagnostic {
  code: string;
  confidence: "observed" | "possible";
  message: string;
  evidence: Evidence[];
  suggestedFixes: string[];
}

export interface AnimationEvidence {
  kind: "transition" | "css-animation" | "web-animation";
  name: string | null;
  playState: AnimationPlayState;
  progress: number | null;
  properties: string[];
  relevance: "direct" | "possible";
}

export interface Explanation {
  ok: true;
  property: string;
  element: { tagName: string; id: string | null };
  resolvedValue: string;
  cascade: { declarations: Declaration[]; leadingAuthorDeclaration: Declaration | null };
  effects: AnimationEvidence[];
  diagnostics: Diagnostic[];
  limitations: Limitation[];
}

export interface ExplainError {
  ok: false;
  code: "no-document" | "invalid-selector" | "no-match" | "invalid-element"
    | "detached-element" | "invalid-property";
  message: string;
}

export type ExplainResult = Explanation | ExplainError;
