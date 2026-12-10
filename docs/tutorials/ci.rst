Regression checks in CI
=======================

Saved expectations let a CI job fail when browser-resolved styles change.
Commit a ``.stylehelp`` file alongside the HTML it references. Example:

.. code-block:: json

   {
     "expectations": [
       {"file": "index.html", "selector": "#message", "property": "color", "value": "blue"}
     ]
   }

From the folder containing that configuration:

.. code-block:: console

   npx --no-install stylehelper check

Exit 0 means all configured expectations passed, or none were configured.
Exit 1 means a mismatch or check error. Ensure the intended expectations
are actually present; an empty configuration is not a meaningful test.

GitHub Actions example
----------------------

This example assumes a static project with StyleHelper already installed
and committed in package.json and package-lock.json. Before registry
publication, use an accessible tarball or other reproducible package
source; do not commit an absolute local-only dependency path.

.. code-block:: yaml

   name: CSS regression
   on: [push, pull_request]
   permissions:
     contents: read
   jobs:
     styles:
       runs-on: ubuntu-24.04
       steps:
         - uses: actions/checkout@v6
         - uses: actions/setup-node@v6
           with:
             node-version: "24"
             cache: npm
         - run: npm ci
           env:
             PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1"
         - run: npx --no-install stylehelper --install-browser --with-deps
         - run: npx --no-install stylehelper check

For a generated static project, add the build step before the check and
ensure the configuration and working directory match the HTML output.
If necessary, copy the configuration to the output and invoke the
installed executable from that directory.

Stable checks
-------------

Use a stable browser version, predictable data, completed stylesheets and
non-animated values. Absolute colors can be normalized; relative lengths
are generally compared as browser-resolved strings. A headless viewport
may not match a user's desktop or mobile view. Use a dedicated browser
test suite to cover additional viewports and interactive states.

Do not run fix commands automatically as part of a regression check.
An edit is verified for the selected finding, not every page sharing the
stylesheet. See :doc:`fixes` for the manual review workflow.

Maintainer CI
-------------

The StyleHelper repository's Verification workflow checks types, unit
tests and installed package smoke tests on Linux, macOS and Windows.
A separate job builds Sphinx with warnings treated as errors and uploads
the generated documentation. The full browser API test suite can be run
locally as described in :doc:`../contributing`.
