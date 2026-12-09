# StyleHelper

StyleHelper explains what the browser reports about a CSS property on a live element. It returns the resolved value, readable CSS declarations, diagnostics with evidence, and suggested fixes. It works with any framework or plain HTML and has zero runtime dependencies. Inspection runs in the browser using the DOM and CSSOM.

## Try it

StyleHelper has yet to be published to npm. Install the built tarball from this checkout for local use.

```sh
npm ci
npm pack
# In the app you want to use it from:
npm install /path/to/stylehelper-0.1.0.tgz
```

```ts
import { explain } from "stylehelper";

const result = explain("#sidebar", "width");

if (result.ok) {
  console.log(result.resolvedValue);
  for (const diagnostic of result.diagnostics) {
    console.log(diagnostic.message, diagnostic.evidence, diagnostic.suggestedFixes);
  }
  console.log(result.cascade, result.limitations);
} else {
  console.warn(result.code, result.message);
}
```

Pass a selector to inspect the first match in the current document, or pass an element directly. Use CSS property spelling such as `min-width` and `--Brand`. An element from a same-origin iframe is supported. Make the call after the element is connected and its stylesheets have loaded. The package can be imported outside a browser, where selector lookups return a structured error.

## Reading the result

| Field | Meaning |
| --- | --- |
| `resolvedValue` | The browser's `getComputedStyle()` value. Depending on the property this can be a computed value or a used value, such as a width in pixels. |
| `cascade.declarations` | Matching declarations from readable, supported author rules and the element's inline style, in inspection order. |
| `cascade.leadingAuthorDeclaration` | The highest-ranked inspected author declaration when the comparison is reliable, or `null`. It accounts for importance, inline precedence, simple selector specificity, and source order. |
| `diagnostics` | Observations and possible explanations, each with evidence and optional fixes. |
| `limitations` | Reasons the inspection could not fully explain the result, with a stylesheet URL where applicable. |

For sizing, diagnostics cover ordinary inline boxes, content-box padding and borders, possible min/max constraints, and flex item sizing on the main axis. Overflow uses scroll and client dimensions, with a separate tentative diagnostic for clipping ancestors. Inheritance hints cover common inherited properties and custom properties. The library never applies suggestions or changes the page.

## Coverage limits

- Browser and user styles, presentation attributes and privacy-restricted selectors can affect the resolved value. The author ranking describes the inspected declarations. Layout, inherited values, CSS-wide keywords such as `revert`, and value resolution can change what those declarations produce.
- Cross-origin stylesheets can apply even when the browser prevents rule inspection. CSS layers, container queries, scoped and nested rules, shadow DOM, animations, and some shorthand or logical-property interactions limit the cascade ranking. StyleHelper flags known gaps and can omit a ranking while still returning the browser's resolved value.
- Specificity is calculated for simple type, class, ID, universal and combinator selectors. Matching selectors with attributes, pseudo-classes, namespaces or escapes may appear without a specificity score.
- Layout diagnostics are heuristics. Transforms, clipping geometry, unusual formatting contexts, and registered custom properties can limit what the evidence proves. The explanations cover the current layout and browser state.

## Development

```sh
npm ci
npm run typecheck
npm test
npx playwright install chromium
npm run test:browser
```

To try the flexbox example, run `npm run build` and then `npm exec -- vite --open /examples/flex-overflow.html` from the project root. Use the example's button to toggle the flex item's minimum width and see the report update.

MIT licensed.
