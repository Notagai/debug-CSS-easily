Command reference
=================

Shell commands
--------------

For a local npm installation, replace ``stylehelper`` with
``npx --no-install stylehelper``.

.. list-table::
   :header-rows: 1
   :widths: 45 55

   * - Command
     - Behavior
   * - ``stylehelper``
     - Start the interactive prompt in the current directory.
   * - ``stylehelper init``
     - Create ``.stylehelp`` if the file is absent.
   * - ``stylehelper check``
     - Check saved expectations and return an exit status.
   * - ``stylehelper --browser chromium|chrome|msedge``
     - Start with managed Chromium, installed Chrome, or installed Edge.
       The option may also precede the shell ``check`` command.
   * - ``stylehelper --install-browser``
     - Install or reuse the matching Chromium headless shell.
   * - ``stylehelper --install-browser --with-deps``
     - Set up Chromium and its system dependencies on supported Linux distributions.
   * - ``stylehelper --help``, ``-h``
     - List startup options and interactive commands.
   * - ``stylehelper --version``, ``-v``
     - Print the installed package version.

Interactive commands
--------------------

Enter these commands at the ``stylehelper ›`` prompt.

.. list-table::
   :header-rows: 1
   :widths: 45 55

   * - Command
     - Behavior
   * - ``scan``
     - Scan the selected page, or select ``index.html`` or the sole HTML
       file in the current directory.
   * - ``scan <html-path>``
     - Select and scan one local HTML file.
   * - ``scan all``
     - Scan the project recursively and assign IDs across all reported pages.
   * - ``inspect <id>``
     - Show evidence, source locations, effects, and limitations for a finding
       from the latest scan.
   * - ``explain <selector> <property>``
     - Explain a property on the first matching element.
   * - ``expect [--save] <selector> <property> <value>``
     - Compare the browser's value with the intended value. Use ``--save``
       to keep the expectation in ``.stylehelp``.
   * - ``fix <ids-or-ranges> [--dry|--yolo]``, ``fix all [--dry|--yolo]``
     - Preview verified edits by default. Use ``--yolo`` to save them.
   * - ``check``
     - Evaluate every saved expectation in ``.stylehelp``.
   * - ``open <html-path>``
     - Select a page so it is ready for inspection.
   * - ``reload``
     - Reload the selected page from disk and clear the old scan IDs.
   * - ``watch [on|off]``
     - Toggle or set automatic reloading and scanning for the selected page.
   * - ``help``
     - Show interactive usage.
   * - ``exit``
     - Close the local server and browser. Ctrl+C also closes the session.

Arguments and paths
-------------------

Quote any path, selector, or value containing spaces. Either quote style works.
Backslashes are literal for Windows paths and CSS escapes. Double a matching
quote to include it within a quoted argument. In an ``expect`` command,
the value may also span several unquoted words.

.. code-block:: text

   scan "pages/about us.html"
   explain '[data-state="menu open"]' display
   expect "#message" color rgb(0, 0, 255)
   fix "0" "3-6" --dry

Relative paths are resolved from the directory where you started StyleHelper.
Use CSS names such as ``font-size`` and ``--Brand``. Custom property names retain
their case.

Check results
-------------

``check`` reports **Pass** when the resolved value matches and **Fail** when
the property resolves to a different value. An unreadable page, missing
element, invalid property, or unsupported value is an **Error**.

The shell command returns status ``0`` if all expectations pass or none are
configured. It returns status ``1`` if any expectation fails or cannot be checked.
