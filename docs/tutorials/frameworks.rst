Using frameworks
================

The CLI serves local static files; it does not run a framework development
server, connect to a remote URL, or implement server-side rendering.
Build your application first, then inspect the HTML output. Client scripts
run in Chromium, so use trusted projects. Network-dependent data and
authentication may require a separate browser-API workflow.

Vite, React, Vue and Svelte
--------------------------

For a standard Vite project using any of these frameworks, first install
the StyleHelper tarball into the project:

.. code-block:: console

   npm install --save-dev /absolute/path/stylehelper-0.1.0.tgz
   npm run build

Vite normally emits ``dist/``. Verify your project's configured output
directory; use that directory if different. From the project root:

.. code-block:: console

   npx --no-install stylehelper

.. code-block:: text

   scan dist/index.html
   explain "#app" display

This works when asset paths resolve from the project server root. If the
build uses root-relative URLs such as /assets/app.js, start StyleHelper
with the static output directory as its working directory instead.
One portable option is to install the CLI globally from the tarball,
then change to the output folder and run ``stylehelper``.
Do not confuse generated CSS with the original component source:
automatic edits affect the file actually served. Prefer correcting the
component or source stylesheet and rebuilding.

React without Vite
~~~~~~~~~~~~~~~~~~

Use your project's actual production build directory (often ``build/``
for Create React App). For statically exported sites, inspect the export
directory. Server-only routes or framework APIs are not available from
StyleHelper's static server. A client-side router may only be inspectable
at the local HTML entry point.

Vue and Svelte applications
~~~~~~~~~~~~~~~~~~~~~~~~~~~

Scoped or generated component selectors can appear in CSSOM after build.
StyleHelper reports the rendered selector, not necessarily the authored
component syntax. SvelteKit or Nuxt projects need a static-compatible
export for CLI inspection; server-only output is not a standalone site.

Browser API in a live framework application
--------------------------------------------

The browser API is often the better option for development servers,
authenticated applications, or state-dependent UI. Import it into
development-only code after the target mounts:

.. code-block:: javascript

   import { explain } from "stylehelper";

   // Run after the relevant component and styles are available.
   const result = explain("#message", "color");
   console.log(result);

In React, call from an effect after mounting; in Vue, after onMounted
(and nextTick if needed); in Svelte, after onMount or tick. These hooks
are framework APIs, not StyleHelper APIs. Avoid running the explanation
during SSR because there is no live browser document. Do not ship debug
logging in a production application unless you intend to.

Limitations
-----------

The CLI scans its default viewport and current initial page state.
It has no command for resizing the viewport, selecting arbitrary routes,
or automating interactions. Use your own Playwright tests or the browser
API for those cases. Source maps from generated CSS to component files
are not interpreted. See :doc:`../reference/browser-api` for the API.
