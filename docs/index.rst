Documentation Home
==================

StyleHelper explains the CSS a browser actually applies. Use the terminal to
scan a local project, trace a computed value to its author declarations, and
check or correct a value you expected. Use the JavaScript API when you already
have a live document and want the same evidence in your own tooling.

Getting started
---------------

Start with :doc:`installation`, then follow :doc:`tutorials/first-scan` using the
fixtures included with the npm package. The tutorial walks through a cascade
conflict from the first scan to a verified edit.

Using StyleHelper
-----------------

See :doc:`tutorials/projects` to scan multiple pages and save expectations.
:doc:`tutorials/fixes` explains how to preview changes, interpret skips, and
apply edits to your stylesheet.

Further guides
--------------

Use :doc:`tutorials/cookbook` for reproducible CSS problems, :doc:`tutorials/frameworks`
for framework builds, and :doc:`tutorials/ci` for automated checks.
For maintainers, see :doc:`architecture`, :doc:`benchmarks`, and :doc:`changelog`.

Reference
---------

The :doc:`reference/cli` lists every command. See :doc:`reference/configuration`
for ``.stylehelp`` options, :doc:`reference/browser-api` for the JavaScript API,
and :doc:`reference/diagnostics` for how to interpret evidence and coverage.

.. toctree::
   :caption: Home
   :hidden:
   :maxdepth: 2

   Documentation Home <self>
   installation
   troubleshooting
   contributing
   changelog

.. toctree::
   :caption: Tutorials
   :hidden:
   :maxdepth: 2

   tutorials/first-scan
   tutorials/projects
   tutorials/fixes
   tutorials/cookbook
   tutorials/frameworks
   tutorials/ci

.. toctree::
   :caption: Reference
   :hidden:
   :maxdepth: 2

   reference/cli
   reference/configuration
   reference/browser-api
   reference/diagnostics
   reference/coverage

.. toctree::
   :caption: Internals
   :hidden:
   :maxdepth: 2

   architecture
   benchmarks
