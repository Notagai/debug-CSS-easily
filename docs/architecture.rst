Architecture and internals
==========================

StyleHelper has two public entry points: a synchronous browser library and
a Node.js terminal application. The browser library does not require the
CLI or the bundled photograph to run. The CLI uses Playwright to load
trusted local HTML and invoke the same underlying explanation engine.

Data flow
---------

.. code-block:: text

   terminal input -> command parser -> Akabeko verification
       -> local HTTP server -> Chromium page -> browser bundle
       -> explain(element, property)
          -> CSSOM cascade + specificity + layers
          -> computed styles + layout measurements + animations
       -> structured report -> terminal formatting / source mapping
       -> optional expectation and verified edit pipeline

The CLI opens the local server and browser lazily, keeps an active page,
and serializes command work. Project scans process up to three pages at
once and close temporary page contexts. The active page has its own
browser context with service workers blocked.

Module map
----------

.. list-table::
   :header-rows: 1

   * - Source module
     - Responsibility
   * - ``src/index.ts``
     - Public explain function, input validation and result composition.
   * - ``src/types.ts``
     - Public discriminated result and evidence types.
   * - ``src/cascade.ts``
     - Traverse CSSOM, collect declarations and rank author evidence.
   * - ``src/specificity.ts``
     - CSS Tree selector parsing, matching and specificity tuples.
   * - ``src/layers.ts``
     - Cascade layer registration and precedence.
   * - ``src/layout.ts``
     - Browser measurements and conservative layout diagnostics.
   * - ``src/animations.ts``
     - Web Animations API evidence and affected properties.
   * - ``src/cli/index.ts``
     - Lifecycle, commands, browser orchestration, output and fixes.
   * - ``src/cli/browser.ts``
     - Browser-side bounded scanning, canonical selectors and expectations.
   * - ``src/cli/site.ts``
     - Static file discovery, localhost server and preview responses.
   * - ``src/cli/locations.ts``
     - CSS Tree and parse5 source-location lookup.
   * - ``src/cli/fix.ts``
     - Strict source edits and checked temporary-file replacement.
   * - ``src/cli/settings.ts``
     - JSON settings, glob filtering and persisted expectations.
   * - ``src/cli/commands.ts``
     - Argument parsing and finding-ID selection.
   * - ``src/cli/akabeko.ts``
     - SHA-256 verification of the packaged image before operations.

Cascade ranking
---------------

The browser provides the resolved value. The engine records matching
readable author declarations in inspection order, then compares importance,
inline precedence, layer order (reversed for important declarations),
specificity and source order. A limitation can suppress the leading author
declaration rather than presenting a misleading winner. Animations and
inheritance are evaluated separately from author ranking.

Source mapping and edits
------------------------

The CSSOM does not reliably expose original source offsets. The CLI parses
local CSS and HTML to match declarations by normalized selector, property,
value and priority. For a repair, it requires an explicit expectation and
a unique eligible top-level ID rule in local CSS. It stages a replacement in
memory, serves the preview to a fresh Chromium page, verifies the expected
result, and only writes on an explicit save command. A temporary file and
original-content check reduce the chance of overwriting a concurrent edit;
this is not a general transaction across all project files.

Packaging and tests
-------------------

tsup produces ESM and CommonJS library builds with TypeScript declarations,
a Node CLI and a browser bundle for injection. Playwright is the runtime
dependency; CSS Tree, parse5 and picomatch are bundled as needed. The npm
files allowlist includes the compiled artifacts and fixture files.

Unit tests cover specificity, settings and source editing; browser tests
exercise the API in live documents; installed-package smoke tests exercise
the tarball CLI, including missing and modified Akabeko bytes.
See :doc:`contributing` for commands and :doc:`benchmarks` for measurement.

Trust boundaries
----------------

The server binds to localhost, checks resolved file paths and does not
accept arbitrary write HTTP methods. Browser scripts and external
resources can still execute or load, so inspect trusted pages. The
Akabeko digest checks one image, not the integrity of the rest of the
package. Help and exit remain available when that check fails.
