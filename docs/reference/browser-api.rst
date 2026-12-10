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

Complete public types
---------------------

The package exports the following TypeScript types alongside the synchronous
``explain`` function. The result is a discriminated union: narrow it with
``result.ok`` before accessing successful-result fields.

.. code-block:: typescript

   import { explain } from "stylehelper";
   import type {
     ExplainResult, Explanation, ExplainError, Declaration,
     Specificity, Evidence, Diagnostic, Limitation, AnimationEvidence
   } from "stylehelper";

   const result: ExplainResult = explain(document.body, "width");
   if (result.ok) {
     const report: Explanation = result;
     console.log(report.cascade.leadingAuthorDeclaration?.selector);
   } else {
     const error: ExplainError = result;
     console.warn(error.code, error.message);
   }

Declaration
~~~~~~~~~~~

.. list-table::
   :header-rows: 1

   * - Field and type
     - Meaning
   * - ``source: "inline" | "stylesheet"``
     - Origin within inspected author CSS.
   * - ``stylesheet: string | null``
     - Stylesheet URL or the inline/adopted label; null for a style attribute.
   * - ``selector: string | null``
     - Rule selector; null for a style attribute.
   * - ``value: string``
     - CSSOM declaration value, not necessarily original source formatting.
   * - ``important: boolean``
     - Whether the declaration has important priority.
   * - ``specificity: Specificity | null``
     - Matching selector's score, or null for inline or incomplete specificity.
   * - ``order: number``
     - Zero-based inspection order among recorded declarations.
   * - ``layer: string[]``
     - Nested layer path; empty for unlayered declarations.

``Specificity`` is a readonly tuple ``[ids: number, classes: number, types: number]``.
The declarations array is in inspection order, not sorted by winner.
The leading declaration is null when ranking cannot be established reliably.

Diagnostic and evidence
~~~~~~~~~~~~~~~~~~~~~~~

``Diagnostic`` contains ``code: string``,
``confidence: "observed" | "possible"``, ``message: string``,
``evidence: Evidence[]``, and ``suggestedFixes: string[]``.
Each ``Evidence`` entry contains ``subject: "element" | "parent" | "ancestor"``,
``field: string``, and ``value: string | number``.
An observed measurement is not a guarantee of an unintended bug.
See :doc:`diagnostics` for the current codes.

AnimationEvidence
~~~~~~~~~~~~~~~~~

.. list-table::
   :header-rows: 1

   * - Field
     - Meaning
   * - ``kind``
     - ``"transition"``, ``"css-animation"``, or ``"web-animation"``.
   * - ``name: string | null``
     - Transition property, animation name, or script animation ID.
   * - ``playState: AnimationPlayState``
     - Browser-reported playback state.
   * - ``progress: number | null``
     - Computed timing progress; null when not available.
   * - ``properties: string[]``
     - Relevant normalized CSS property names in the effect.
   * - ``relevance``
     - ``"direct"`` or ``"possible"`` (for example an animated custom property).

Limitation
~~~~~~~~~~

``Limitation`` has ``message: string``, optional ``stylesheet: string``
and ``suggestedFixes: string[]`` fields, and a code from:
``inaccessible-stylesheet``, ``unsupported-rule``, ``unknown-specificity``,
``shadow-dom``, ``animation``, ``logical-sizing``, or ``no-layout-box``.
These are the declared type members; a given release may not emit every member.

Runtime contract
----------------

The library does not open a browser for you. Call it in the browser after
the target is connected and styles are loaded. The function does not write
stylesheets. It inspects the first matching element, not every match.
For dynamic applications, repeat the call after the relevant state changes.
Computed values may differ from the source notation. No network service or
AI model is required for the explanation engine.
