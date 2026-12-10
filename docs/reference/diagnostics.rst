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
