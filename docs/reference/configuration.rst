Project configuration
=====================

``.stylehelp`` is optional JSON in the directory where you start StyleHelper.
Create the file with ``stylehelper init``, then edit it or use ``expect --save``
to add expectations from the terminal. Repeating ``init`` preserves the file.

File format
-----------

.. code-block:: json

   {
     "include": ["public/**/*.html", "public/**/*.htm"],
     "ignore": ["public/old/**"],
     "expectations": [
       {
         "file": "public/index.html",
         "selector": "#message",
         "property": "color",
         "value": "blue"
       }
     ]
   }

.. list-table::
   :header-rows: 1
   :widths: 25 20 55

   * - Key
     - Type
     - Default and behavior
   * - ``include``
     - Array of globs
     - Defaults to ``["**/*.html", "**/*.htm"]``. A page must match at least
       one pattern to appear in ``scan all``.
   * - ``ignore``
     - Array of globs
     - Defaults to ``[]``. Matching pages are omitted from ``scan all``.
   * - ``expectations``
     - Array of objects
     - Defaults to ``[]``. Each object needs a ``file``, ``selector``,
       ``property``, and ``value`` string.

Use project-relative paths and forward slashes in glob patterns. Scope filters
apply to ``scan all``. Explicit file scans can select other paths. The
``check`` command runs saved expectations regardless of scan scope.

Saved expectations
------------------

The ``file`` must identify a local HTML page inside the project. The selector
matches the first applicable element. Values are compared with CSS as resolved
by the browser. For example, ``blue`` can match ``rgb(0, 0, 255)``. For a value
that depends on layout, such as a percentage width, save its expected resolved
value, such as ``180px``.

Plain ``expect`` sets a temporary expectation for the selected page. During
the session, that value takes priority in the scan over a saved expectation
for the same element and property. To keep a change, run ``expect --save``
or update the JSON directly. To remove an expectation, delete its object
from the array.
