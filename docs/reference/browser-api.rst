Browser API
===========

Import
------

Use the library inside a live browser document. The package exports ESM and
CommonJS, with matching TypeScript declarations.

.. code-block:: javascript

   import { explain } from "stylehelper";

   const report = explain("#message", "color");
   if (report.ok) {
     console.log(report.resolvedValue);
     console.table(report.cascade.declarations);
   } else {
     console.warn(report.code, report.message);
   }

explain(target, property)
-------------------------

``target`` accepts a CSS selector string or a DOM ``Element``. A selector
must be valid and selects the first match in the current document. A
connected element from a same-origin iframe is supported. Call the function
after the page and its stylesheets have loaded.

``property`` accepts a supported CSS property in CSS notation, including
custom properties. The function reads DOM and CSSOM data synchronously.

Successful result
-----------------

.. list-table::
   :header-rows: 1
   :widths: 40 60

   * - Field
     - Meaning
   * - ``ok``
     - ``true`` for a successful inspection.
   * - ``property``, ``element``
     - Normalized property name and the element's tag and ID.
   * - ``resolvedValue``
     - The browser's ``getComputedStyle()`` value.
   * - ``cascade.declarations``
     - Matching readable author declarations in inspection order. Entries
       describe the source, selector, value, priority, specificity, and layer.
   * - ``cascade.leadingAuthorDeclaration``
     - Highest-ranked inspected author declaration when a reliable comparison
       is possible, or ``null``.
   * - ``effects``
     - Relevant transitions and CSS or script-created animations.
   * - ``diagnostics``
     - Messages with confidence, evidence, and optional suggested fixes.
   * - ``limitations``
     - Reasons inspection could not fully explain the value.

Errors
------

An unsuccessful result has ``ok: false``, ``code``, and ``message``.

.. list-table::
   :header-rows: 1
   :widths: 32 68

   * - Code
     - Cause
   * - ``no-document``
     - A selector was used outside a browser document.
   * - ``invalid-selector``
     - The browser could not parse the selector.
   * - ``no-match``
     - No element matched the selector.
   * - ``invalid-element``
     - The target was neither a selector nor a valid DOM element.
   * - ``detached-element``
     - The element has no live document for style inspection.
   * - ``invalid-property``
     - The browser did not accept the property name.

See :doc:`diagnostics` for limits shared by the API and CLI.
