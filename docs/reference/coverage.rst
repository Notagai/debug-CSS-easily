CSS coverage matrix
===================

Coverage refers to StyleHelper's explanation, not whether Chromium itself
renders a feature. A valid browser-resolved value can be available even when
the cause cannot be reconstructed. This matrix describes version 0.1.0.

.. list-table::
   :header-rows: 1
   :widths: 30 20 50

   * - Feature
     - Coverage
     - Notes
   * - CSS longhands
     - Supported
     - Browser-resolved value and readable matching author declarations.
   * - Custom properties
     - Partial
     - Case preserved; dependency chains and registration are not fully traced.
   * - Shorthands and all
     - Partial
     - CSSOM evidence may be available; ranking can be withheld.
   * - Normal / important rules
     - Supported
     - Author importance, inline styles, layers, specificity and order.
   * - Selector lists and functional pseudo-classes
     - Supported subset
     - Matching branch specificity; is, not, has, where and nth-child of selectors.
   * - Namespace and private selector contexts
     - Partial
     - Unsupported or unknown specificity can prevent ranking.
   * - Media queries and supports
     - Supported
     - Active conditions evaluated in the current browser environment.
   * - Imports and layers
     - Supported subset
     - Readable active imports and registered layer ordering; escaped layer names can be incomplete.
   * - Container queries, scope, CSS nesting
     - Limited
     - Unsupported rule contexts may be reported; no full reconstruction.
   * - Inline and adopted styles
     - Supported subset
     - Readable rules; source lines may be unavailable for dynamic CSS.
   * - Cross-origin CSS
     - Partial
     - Browser may apply CSS whose rules are inaccessible.
   * - Inheritance and variables
     - Partial
     - Possible inheritance evidence; no complete variable-resolution graph.
   * - Shadow DOM, slots, host rules
     - Partial
     - Some author sources may be missing; automatic scan does not walk shadow roots.
   * - Flex sizing and overflow
     - Heuristic
     - Box, flex and clipping evidence; not a complete layout solver.
   * - Grid, positioning, transforms
     - Resolved value
     - No dedicated full grid, positioning or transform diagnostic engine.
   * - Animations and transitions
     - Partial
     - Relevant active effects reported; not a complete animation cascade trace.
   * - User and UA rules
     - Resolved value
     - Not enumerated as author declarations.
   * - Pseudo-elements
     - Limited
     - Public API expects a real DOM Element, not a pseudo-element target.
   * - Automatic fixes
     - Narrow
     - Explicit expected value, unique ID selector, single top-level local CSS declaration and verified preview.

Automatic scan scope
--------------------

The scanner walks visible-layout elements in the document body, checks a
fixed set of 23 properties (common color, typography, display, sizing,
flex and overflow properties), and stops at a bounded time or finding
count. It is not a complete CSS linter. Explicit expectations and direct
explanations are the recommended way to inspect specific properties.

See :doc:`diagnostics` for evidence and limitation codes, and
:doc:`../tutorials/fixes` for source-edit eligibility.
