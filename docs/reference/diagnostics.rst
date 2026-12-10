Reading diagnostics
===================

Resolved values and author rules
--------------------------------

The resolved value comes from the browser. It can be a computed value or a
used value such as a width in pixels. The declaration ranked highest among
readable author rules is a separate piece of evidence. Inheritance, relative
units, animations, and layout can affect the resolved value.

The cascade inspector accounts for importance, selector specificity, source
order, inline styles, and supported cascade layers. With a selector list, it
compares the branches that match. It reports animation and transition evidence
separately from author ranking.

Scan findings
-------------

The CLI scans common properties on elements with layout boxes in the document
body. It looks for competing author values and evidence such as clipping,
overflow, and probable sizing constraints. A scan may stop at 150 elements,
100 heuristic findings, or its time budget. Saved expectations are also
evaluated. Use ``explain`` for a specific supported property or element.

Treat findings as leads for investigation. A cascade override may be part of
the intended design, and elements can overflow intentionally. An expectation
supplies the value you want to verify.

Source locations
----------------

``inspect`` and ``explain`` can map a declaration back to a local stylesheet
or an embedded style block when the match is unique. A location labeled
``(rule)`` points to the containing selector. Inline style attributes can be
located for elements with a unique ID in the HTML source. Ambiguous or dynamic
sources may only show a file or stylesheet URL.

Coverage limits
---------------

* Cross-origin CSS can apply even when the browser hides its rules. The
  resolved value remains available. Same-origin or CORS-enabled stylesheets
  can expose more author evidence.
* Shadow DOM, container queries, scoped and nested rules, presentation
  attributes, user styles, and some logical or shorthand interactions can
  limit coverage.
* Layout evidence is heuristic. Transforms, clipping geometry, unusual
  formatting contexts, and inherited custom properties can affect the result.
* The terminal uses a headless Chromium viewport. A different viewport,
  browser, or animation state may produce a different resolved value.

Diagnostic catalog
------------------

.. list-table::
   :header-rows: 1

   * - Code
     - Confidence and interpretation
   * - ``author-cascade``
     - Observed: more than one inspected declaration and a reliable leading author declaration.
   * - ``possible-inheritance``
     - Possible: the element and parent resolve to the same value under inheritance-compatible conditions.
   * - ``inline-sizing``
     - Possible: ordinary non-replaced inline boxes do not take width and height as block boxes do.
   * - ``min-size-boundary``
     - Possible: the resolved dimension is approximately equal to a pixel minimum.
   * - ``max-size-boundary``
     - Possible: the resolved dimension is approximately equal to a pixel maximum.
   * - ``content-box-sizing``
     - Observed: nonzero padding or borders are added outside the content size.
   * - ``flex-main-size``
     - Possible: a flex parent can adjust item size through basis, growth and shrinkage.
   * - ``flex-auto-minimum``
     - Possible: automatic minimum size can prevent a flex item shrinking below its content.
   * - ``content-overflow``
     - Observed: scroll dimension exceeds client dimension on the measured axis.
   * - ``ancestor-clipping``
     - Possible: element bounds extend beyond a clipping ancestor's client area.
   * - ``animation-effect``
     - Observed for a direct effect with known timing progress; otherwise possible.

Limitation catalog
------------------

.. list-table::
   :header-rows: 1

   * - Code
     - Interpretation and next action
   * - ``inaccessible-stylesheet``
     - CSSOM rules unavailable; inspect resolved values or serve controlled CSS with readable CORS settings.
   * - ``unsupported-rule``
     - Rule context, reset, shorthand or selector context prevents reliable ranking; inspect the original CSS.
   * - ``unknown-specificity``
     - A selector cannot be fully matched or scored; use DevTools to confirm precedence.
   * - ``shadow-dom``
     - Host, slot or shadow-tree author sources may be missing.
   * - ``logical-sizing``
     - Physical and logical sizing declarations can overlap; inspect writing mode and both names.
   * - ``no-layout-box``
     - No measurable box; inspect display, connection and visibility.
   * - ``animation``
     - Reserved in the public limitation type; active animation evidence is currently reported through effects and diagnostics.

Confidence is about evidence, not severity. An intentional override may
produce an observed finding, while a possible flex constraint might explain
a real bug. The tool does not assign a global bug severity. Automatic scans
surface a subset of diagnostics; direct ``explain`` calls expose the broader
result. Use :doc:`coverage` for the feature-by-feature boundaries.
