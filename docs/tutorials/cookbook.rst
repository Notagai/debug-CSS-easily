CSS debugging cookbook
======================

These examples use plain HTML and a local stylesheet. Save the files in a
scratch project containing the installed StyleHelper package, start
``npx --no-install stylehelper``, and enter commands at the prompt.
The outputs below are illustrative summaries of expected evidence, not
captured terminal transcripts. Finding IDs vary by scan.

Recipe 1: A paragraph stays red
-------------------------------

Save this as ``index.html``:

.. code-block:: html

   <!doctype html>
   <html lang="en">
   <head><meta charset="utf-8"><link rel="stylesheet" href="styles.css"></head>
   <body><p id="message" class="notice">Hello</p></body>
   </html>

Save this as ``styles.css``:

.. code-block:: css

   .notice { color: blue; }
   #message { color: red; }

.. code-block:: text

   scan index.html
   explain "#message" color
   expect --save "#message" color blue
   scan index.html

The resolved color is red (normally ``rgb(255, 0, 0)``). The ID rule ranks
above the class rule. Read the fresh scan, inspect its matching finding,
and substitute its ID for N below.

.. code-block:: text

   inspect N
   fix N --dry
   fix N --yolo
   check

The eligible edit changes the unique ID declaration in the external CSS
file, not every occurrence of red. A successful check confirms blue on
that page. Review the diff with Git.

Recipe 2: The wrong layer wins
------------------------------

Reuse the HTML, but replace the stylesheet with:

.. code-block:: css

   @layer base, components;
   @layer base { #message { color: red; } }
   @layer components { p { color: blue; } }

Run ``explain "#message" color`` after reloading. Normal declarations in
later layers take precedence even with lower selector specificity.
Reverse the layer order to prefer the base layer, or change the intended
declaration. Important declarations reverse layer precedence. Nested layer
rules are not eligible for automatic edits in this version.

Recipe 3: Width includes unexpected space
------------------------------------------

Use the same HTML and CSS:

.. code-block:: css

   #message { width: 200px; padding: 20px; border: 5px solid black; }

.. code-block:: text

   reload
   explain "#message" width

The content width is 200px, while the border box is 250px. The
``content-box-sizing`` diagnostic describes this difference.
If 200px should include border and padding, manually add
``box-sizing: border-box``, reload and inspect again. A check of the resolved
width alone does not assert the outer bounding rectangle.

Recipe 4: A flex item refuses to shrink
---------------------------------------

Replace the body with:

.. code-block:: html

   <div class="row"><div id="message">AnUnbreakableVeryLongWord</div><div>Other</div></div>

.. code-block:: css

   .row { display: flex; width: 160px; }
   #message { width: 150px; flex-shrink: 1; }

Run ``reload`` and ``explain "#message" width``.
Look for ``flex-main-size`` and possible ``flex-auto-minimum`` evidence.
Try ``min-width: 0`` and an appropriate wrapping rule if the item should
shrink and wrap. This is a manual design choice, not a universal fix.

Recipe 5: Clipped content
-------------------------

Replace the body and stylesheet with:

.. code-block:: html

   <div id="clip"><div id="message">Wide content</div></div>

.. code-block:: css

   #clip { width: 100px; overflow: hidden; }
   #message { width: 240px; }

.. code-block:: text

   reload
   explain "#clip" overflow-x
   explain "#message" width

The first explanation can observe a scroll width larger than the client
width; the second can flag a clipping ancestor. Decide whether to resize,
wrap, or allow scrolling. Overflow may be intentional.

Recipe 6: An animation changes the resolved value
--------------------------------------------------

Reuse the paragraph markup and set:

.. code-block:: css

   #message { opacity: 1; animation: fade 10s infinite alternate; }
   @keyframes fade { from { opacity: 1; } to { opacity: 0; } }

Run ``reload`` and ``explain "#message" opacity``. The author declaration
can remain 1 while the browser reports an intermediate value. Inspect
animation effects and timing; disable the animation manually for a stable
regression check.

Recipe 7: Inherited values and inaccessible CSS
------------------------------------------------

Set ``body { color: purple; }`` with no local paragraph color.
``explain "#message" color`` can report possible inheritance.
When third-party stylesheets are not readable through the CSSOM, the
resolved value may still be correct while the leading declaration is
unknown. Do not treat a missing leading declaration as proof that no CSS
applies.

Debugging workflow
------------------

Use scan to discover leads, inspect or explain to collect evidence, expect
to state intent, fix with a preview only when eligible, and check to guard
against regressions. When switching examples, remove or update old saved
expectations. Read :doc:`../reference/coverage` before interpreting a
missing diagnostic as a successful result.
