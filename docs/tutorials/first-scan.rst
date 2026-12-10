1. Your first scan
==================

This walkthrough uses a message that should be blue. A more specific rule
currently sets it to red.

Prepare the fixture
-------------------

After installing the tarball, copy
``node_modules/stylehelper/examples/terminal`` to ``terminal-fixtures`` inside
your scratch project.

.. code-block:: bash

   cp -R node_modules/stylehelper/examples/terminal terminal-fixtures
   npx --no-install stylehelper

.. code-block:: powershell

   Copy-Item node_modules/stylehelper/examples/terminal terminal-fixtures -Recurse
   npx.cmd --no-install stylehelper

Select a page
-------------

At the StyleHelper prompt, start with the fixture's index page.

.. code-block:: text

   scan "terminal-fixtures/index.html"
   inspect 0

The fixture reports a color conflict for ``#message`` and horizontal overflow
for ``#clipped``. The ID in brackets identifies a finding from the latest
scan. In the color explanation, the star marks the highest-ranked inspected
author declaration. The source locations point to the red and blue rules.

Tell StyleHelper the intended value
-----------------------------------

.. code-block:: text

   expect "#message" color blue
   fix 0

The first command records the intended value for this session. The second
previews the verified edit to the ID rule. If the preview matches what you
want, save that change and retest it.

.. code-block:: text

   fix 0 --yolo
   expect "#message" color blue
   exit

The next scan still shows the clipped box. Its overflow is a separate finding.
For a detailed explanation of the edit checks, see :doc:`fixes`.
