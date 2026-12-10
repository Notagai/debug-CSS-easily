3. Preview and apply fixes
==========================

Select findings
---------------

Fix commands use IDs from the latest scan. Give one ID, several IDs, inclusive
ranges, or ``all``. Overlapping selections are evaluated once per finding.

.. code-block:: text

   fix 0
   fix 1 3-6 --dry
   fix all --dry

``fix`` previews edits by default. The report shows the target file, line,
original declaration, and replacement. When previewing a batch, StyleHelper
evaluates later findings with earlier proposed changes in memory.

Apply a verified edit
---------------------

Once you have reviewed the proposed changes, rerun the selection with
``--yolo``.

.. code-block:: text

   fix 1 3-6 --yolo

StyleHelper verifies each change again and saves it to the original stylesheet.
The file's other CSS remains as it was. The command saves files directly.
Use your regular version control workflow to commit them. StyleHelper rescans
after applying edits. Read the fresh report before using more IDs.

What makes an edit eligible
---------------------------

StyleHelper needs an intended value from ``expect`` or ``.stylehelp``. It looks
for a single winning top-level declaration in a local CSS file, in a rule whose
selector is the element's unique ID. It changes that declaration's value in
the preview and checks the result in Chromium before using it.

For example, ``overflow: hidden`` can affect both axes. If the requested change
is to ``overflow-x``, the existing shorthand may prevent a safe targeted edit.
StyleHelper reports the reason for each skipped finding. Use ``inspect`` or
``explain`` to identify what to adjust manually.

.. warning::

   A shared stylesheet can affect multiple pages. The edit is verified against
   the page for the selected finding. Use ``check`` after saving to verify other
   pages that have expectations in ``.stylehelp``.
