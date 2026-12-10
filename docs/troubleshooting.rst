Troubleshooting
===============

Akabeko is missing or corrupted
------------------------------

The StyleHelper prompt, help, and exit remain available. The CLI checks the
bundled ``assets/Akabeko0926.webp`` against its expected SHA-256 digest before
running operational commands or automatic watch scans. If you see
``dependency akabeko missing or corrupted.``, reinstall StyleHelper to restore
the bundled image.

The digest covers the Akabeko image only. Other package files can be corrupted
while the image still passes verification. The browser API runs independently
of this CLI check.

Chromium is missing
-------------------

Run the installer from the same environment where you start StyleHelper.

.. code-block:: console

   npx --no-install stylehelper --install-browser

This is useful if npm skipped lifecycle scripts or a different
``PLAYWRIGHT_BROWSERS_PATH`` was set during installation. If the download fails
behind a proxy, follow the
`Playwright browser installation guidance <https://playwright.dev/docs/browsers#install-behind-a-firewall-or-a-proxy>`_
or start StyleHelper with a locally installed Chrome or Edge.

Linux reports missing browser libraries
---------------------------------------

Playwright's Chromium also needs shared libraries from the operating system.
On a supported Debian or Ubuntu installation, run the explicit dependency
installer. It may ask for administrator access.

.. code-block:: console

   npx --no-install stylehelper --install-browser --with-deps

For CI images and supported distributions, see
`Playwright browser dependencies <https://playwright.dev/docs/browsers#install-system-dependencies>`_.

PowerShell blocks the command
-----------------------------

Invoke npm's Windows command shim directly.

.. code-block:: powershell

   npx.cmd --no-install stylehelper

After a global install, use ``stylehelper.cmd``. If the command is unavailable,
open a new terminal or use the local npm installation instructions.

StyleHelper cannot find or load a page
--------------------------------------

Check the directory where you started the tool. Use ``scan "path/to/page.html"``
to select the page explicitly. The local server serves static files, so run
your framework's build first and start StyleHelper from its output folder.
``scan all`` also uses the include and ignore patterns in ``.stylehelp``.

If a stylesheet is missing, check paths relative to the HTML file and confirm
that the referenced files are in the directory being served. Opening a file
outside your project uses that file's directory as the server root.

The resolved value differs from the declaration
------------------------------------------------

Check for inheritance, CSS variables, unit conversion, animations, and layout
constraints. For example, an author width of ``50%`` can resolve to
``180px``. Record ``180px`` if that is what you intend to test.

If the browser applies cross-origin CSS while withholding rule access,
StyleHelper can still show the resolved value. See
:doc:`reference/diagnostics` for coverage and source-location limits.

Fix did not change the stylesheet
---------------------------------

``fix`` previews by default. Review the preview and use ``--yolo`` to save.
If the finding was skipped, check the reported reason and whether an intended
value is available from ``expect`` or ``.stylehelp``. See
:doc:`tutorials/fixes` for eligibility and examples.
