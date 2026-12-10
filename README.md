# StyleHelper

The [documentation site source](docs/index.rst) covers installation, tutorials, every CLI command, and the browser API. See [building the documentation](docs/contributing.rst) to preview it locally. For practical examples, read the [debugging cookbook](docs/tutorials/cookbook.rst), [framework guide](docs/tutorials/frameworks.rst), or [CI guide](docs/tutorials/ci.rst). For technical details, see the [architecture](docs/architecture.rst), [coverage matrix](docs/reference/coverage.rst), [benchmark methodology](docs/benchmarks.rst), and [changelog](docs/changelog.rst).

StyleHelper explains what the browser reports about a CSS property on a live element. It returns the resolved value, readable CSS declarations, diagnostics with evidence, and suggested fixes. Use the terminal to inspect local HTML pages, or call the browser API from any framework or plain HTML. Both use the browser's DOM and CSSOM. The terminal uses Playwright and the browser bundle is self-contained.

## Try the terminal

Use Node.js 20 or later. Build a tarball from the checkout, then install it in the project you want to inspect. If you already have the tarball, start at the install step.

```sh
npm ci
npm pack
# In the project to inspect
npm install "path/to/stylehelper-0.1.0.tgz"
npx --no-install stylehelper
```

The npm install step runs Playwright's Chromium setup and reuses its browser cache. If npm lifecycle scripts are disabled, use `npx --no-install stylehelper --install-browser` to run setup explicitly. Set `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` before installing if you plan to use an installed browser with `--browser chrome` or `--browser msedge`.

For a global install, run `npm install -g "path/to/stylehelper-0.1.0.tgz"`, then run `stylehelper` from the directory you want to inspect. On Windows, use `npx.cmd` or `stylehelper.cmd` if PowerShell blocks the corresponding script.

At the prompt, use `scan "pages/about us.html"` for a specific page or `scan all` for the project. A bare `scan` uses the selected page, or it looks for `index.html` or a sole HTML file in the current directory. StyleHelper serves static assets from the current directory, or the HTML file's directory if the file is outside it. Open pages you trust. Page scripts run in Chromium, and external resources can load over the network. For a framework project, run its build and start StyleHelper from the static output folder.

| Command | What it does |
| --- | --- |
| `scan [html path]` | Scan the selected page or select and scan a specific HTML file. |
| `scan all` | Recursively scan `.html` and `.htm` files in the current directory, skipping hidden entries, dependencies, and symbolic links. |
| `inspect <id>` | Show declarations with source locations where available, evidence, suggestions, effects, and limitations from the latest scan. |
| `fix <id or range> [...] [--dry or --yolo]` / `fix all` | Preview verified edits by default. Add `--yolo` to save them to the original CSS files. |
| `check` | Check the expectations saved in `.stylehelp` and report passes, mismatches, and errors. |
| `explain <selector> <property>` | Explain the resolved property for the first element that matches. |
| `expect [--save] <selector> <property> <value>` | Record the intended value, compare it with the result, and explain a mismatch. Add `--save` to write it to `.stylehelp`. |
| `open <html path>` | Open a different local HTML file. Relative paths start at the directory where you launched StyleHelper. |
| `reload` | Reload the current page from disk and clear prior scan IDs. |
| `watch [on\|off]` | Toggle or set automatic reload and scan when HTML, CSS, scripts, or common static assets change. |
| `help` | Show command usage and an example. |
| `exit` | Close the browser and local server. Ctrl+C and end-of-input also close the session. |

Quote selectors, paths, and values that contain spaces. Either quote style works. For example, `explain '[data-note="hello world"]' color`. Backslashes are literal, including in Windows paths and CSS escapes. Double a matching quote to include it inside a quoted argument.

An override or overflow can be intentional. The scan samples up to 150 elements with layout boxes in the document body and checks a fixed set of common properties. It reports when it reaches its time or findings limit. Use `explain` to inspect other supported properties or elements. `expect` compares the browser's resolved serialization and recognizes equivalent absolute color spellings such as `blue` and `rgb(0, 0, 255)`. For a context-dependent value like `50%`, give its expected resolved value, for example `180px`. The terminal uses a headless Chromium viewport and inherits the browser API's CSSOM coverage limits below.

Each finding has its own block and an ID starting at zero. Project scans group findings by file and give every finding a unique ID across the report. They scan up to three pages at a time while keeping the results in file order. Select an individual page with `scan <html path>` or `open <html path>` before using `explain`, `expect`, or `watch` on it.

Use `fix 1`, `fix 3-6`, `fix "1" "5" "0-8"`, or `fix all`. Ranges include both ends. A recorded `expect` mismatch can appear as a finding on its own after `scan`. Each page keeps its own expectations during the session.

`fix 0` and `fix 0 --dry` show the file, line, and before-and-after declaration. `fix 0 --yolo` writes the verified change to the original CSS file. An edit is eligible when StyleHelper can locate a single winning, top-level declaration targeting the element by its unique ID and Chromium confirms the expected result. Shared stylesheets can affect other pages. StyleHelper reports skipped findings individually and rescans after a successful save, so IDs can change.

`inspect` and `explain` show declaration line numbers for local CSS and embedded rules when the source match is unique. If only the containing CSS rule can be located, it is labeled as a rule location. Inline style attributes can be located by a unique element ID. Dynamic, remote, and ambiguous sources may only have a filename or stylesheet URL.

Try the [manual terminal fixtures](examples/terminal/README.md) to see a cascade conflict, clipped content, and live reload.

### Project settings

Run `stylehelper init` from the project root to create an optional JSON file named `.stylehelp`. For a local install, use `npx --no-install stylehelper init`. Running it again leaves the existing file intact.

```json
{
  "include": ["**/*.html", "**/*.htm"],
  "ignore": ["archive/**"],
  "expectations": [
    { "file": "index.html", "selector": "#message", "property": "color", "value": "blue" }
  ]
}
```

`include` and `ignore` limit `scan all`. Use project-relative globs with forward slashes. Explicit file scans can still open files outside the configured scope. Each scan reads the settings from the directory where you started StyleHelper.

Use `expect --save "#message" color blue` after selecting a page to save an expectation for that page. StyleHelper creates `.stylehelp` if needed. Saved expectations are checked on future scans and can guide `fix`. Plain `expect` applies only to the current session.

Run `check` at the prompt for a report on all saved expectations, including pages outside the `scan all` filters. Run `stylehelper check` from your regular terminal for the same report with exit status `0` if all saved expectations pass or none are configured, and `1` if anything fails or cannot be checked.

## Use the browser API

```ts
import { explain } from "stylehelper";

const result = explain("#sidebar", "width");

if (result.ok) {
  console.log(result.resolvedValue);
  for (const diagnostic of result.diagnostics) {
    console.log(diagnostic.message, diagnostic.evidence, diagnostic.suggestedFixes);
  }
  console.log(result.cascade, result.effects, result.limitations);
} else {
  console.warn(result.code, result.message);
}
```

Pass a selector to inspect the first match in the current document, or pass an element directly. Use CSS property spelling such as `min-width` and `--Brand`. An element from a same-origin iframe is supported. Make the call after the element is connected and its stylesheets have loaded. The package can be imported outside a browser, where selector lookups return a structured error.

## Reading the result

| Field | Meaning |
| --- | --- |
| `resolvedValue` | The browser's `getComputedStyle()` value. Depending on the property this can be a computed value or a used value, such as a width in pixels. |
| `cascade.declarations` | Matching declarations from readable, supported author rules and the element's inline style, in inspection order. Each declaration has a layer path, which is empty for unlayered and inline styles. |
| `cascade.leadingAuthorDeclaration` | The highest-ranked inspected author declaration when the comparison is reliable, or `null`. It accounts for importance, inline precedence, cascade layers, selector specificity, and source order. |
| `effects` | Active or pending CSS animations, transitions, and script-created animations with observable keyframes relevant to the property. |
| `diagnostics` | Observations and possible explanations, each with evidence and optional fixes. |
| `limitations` | Reasons the inspection could not fully explain the result, with a stylesheet URL where applicable. |

For sizing, diagnostics cover ordinary inline boxes, content-box padding and borders, possible min/max constraints, and flex item sizing on the main axis. Overflow uses scroll and client dimensions, with a separate tentative diagnostic for clipping ancestors. Inheritance hints cover common inherited properties and custom properties. The library never applies suggestions or changes the page.

## Cascade and animation coverage

StyleHelper handles named, anonymous, nested, and imported cascade layers. Specificity covers attribute selectors and functional selectors such as `:is()`, `:where()`, `:not()`, `:has()`, and `:nth-child(... of ...)`. In a selector list, only matching branches participate. The author ranking and animation effects are reported independently, so an interpolated value can be compared with the underlying declaration. Effects on ancestors and indirect animation effects through layout may require browser DevTools.

A cross-origin stylesheet can apply while the browser blocks access to its rules. StyleHelper still reports the resolved value and declarations it could read. For a stylesheet you control, serve it from the page's origin or use a CORS-enabled link.

```html
<link rel="stylesheet" href="https://static.example.com/site.css" crossorigin="anonymous">
```

For this example, the stylesheet response must allow the page's origin with an `Access-Control-Allow-Origin` header. StyleHelper reads the browser's existing CSSOM and makes no network requests. [Cross-origin settings](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/crossorigin)

## Coverage limits

- Browser and user styles, presentation attributes and privacy-restricted selectors can affect the resolved value. Layout, inherited values, CSS-wide keywords such as `revert-layer`, and value resolution can change what the leading author declaration produces.
- Unreadable sheets, container queries, scoped and nested rules, shadow DOM, CSS namespaces, and some shorthand or logical-property interactions can limit the author ranking. StyleHelper flags known gaps and can omit a ranking while still returning the browser's resolved value.
- Layout and inheritance diagnostics are heuristics. Transforms, clipping geometry, unusual formatting contexts, and registered custom properties can limit what the evidence proves.

## Development

```sh
npm ci
npm run typecheck
npm test
npx playwright install chromium firefox webkit
npm run test:browser
```

To try the flexbox example, run `npm run build` and then `npm exec -- vite --open /examples/flex-overflow.html` from the project root. Use the example's button to toggle the flex item's minimum width and see the report update.

MIT licensed. The bundled CSS Tree selector parser is credited in THIRD-PARTY-NOTICES.txt.
