2. Scan a project
=================

Scan multiple pages
-------------------

Run StyleHelper from your project's root and enter ``scan all``. The report
groups findings by HTML file, and IDs are unique across the report. StyleHelper
discovers nested ``.html`` and ``.htm`` files and scans up to three pages at a
time. It skips hidden entries, dependency folders, and symlinks during discovery.

Use ``inspect <id>`` on an ID in any page's group. To select a page for
``explain``, ``expect``, or ``watch``, use ``scan <path>`` or ``open <path>``.

Set the scan scope
------------------

From your regular terminal, run ``stylehelper init`` or
``npx --no-install stylehelper init``. It creates an optional ``.stylehelp`` file
in the current folder. This example scopes project scans to public HTML while
excluding generated previews.

.. code-block:: json

   {
     "include": ["public/**/*.html", "public/**/*.htm"],
     "ignore": ["public/previews/**"],
     "expectations": []
   }

An explicit scan such as ``scan "public/previews/log.html"`` can still open a
page excluded from the project scan. See :doc:`../reference/configuration` for
the full file format.

Keep an expectation
-------------------

Select a page, then record an expectation you want to check again later.

.. code-block:: text

   scan "public/index.html"
   expect --save "#message" color blue
   check

A plain ``expect`` is useful for a one-session debugging experiment.
``expect --save`` stores the page, selector, property, and value in
``.stylehelp``. Future scans can include a mismatch as a finding.

Run ``check`` at the prompt or ``npx --no-install stylehelper check`` from your
regular terminal. ``check`` evaluates the saved expectations directly, including
expectations for pages outside the ``scan all`` scope.

Watch the selected page
-----------------------

Use ``watch on``, edit a stylesheet in your editor, and save. StyleHelper reloads
the selected page and refreshes its findings. Use ``watch off`` to stop watching
or ``reload`` to refresh the page once. Any new scan can change finding IDs.
