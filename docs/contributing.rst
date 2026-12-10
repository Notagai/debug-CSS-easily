Contributing
============

Build and test the package
--------------------------

From the repository root, install dependencies and run the local checks.

.. code-block:: console

   npm ci
   npm run typecheck
   npm test
   npm run build
   npm run test:package

The package check builds and installs a tarball into a fresh temporary project.
It exercises Chromium setup, page selection, source mapping, saved expectations,
dry-run previews, and writes through the installed npm command.

To run the browser API suite, install the three test browsers first.

.. code-block:: console

   npx playwright install chromium firefox webkit
   npm run test:browser

On a supported Linux distribution, add ``--with-deps`` to the Playwright
install command if system libraries need installing. GitHub Actions runs the
package check on Linux, macOS, and Windows.

Build the documentation
-----------------------

Use Python 3.12 and install the documentation requirements.

.. code-block:: console

   python -m pip install -r docs/requirements.txt
   python -m sphinx -W --keep-going -b html docs docs/_build/html
   python -m http.server 8000 --bind 127.0.0.1 --directory docs/_build/html

Open ``http://127.0.0.1:8000`` to preview the site and its search. The
navigation comes from the table-of-contents trees in ``docs/index.rst``.
Use reStructuredText sections and cross-references when adding pages.

Hosting
-------

The repository's ``.readthedocs.yaml`` configures a Sphinx build for Read the
Docs. Import the GitHub repository into Read the Docs to enable that build.
The HTML output also works on a static file host. The project title and
displayed package version come from the Sphinx configuration and
``package.json``.
