Installation
============

Requirements
------------

* Node.js 20 or later and npm. A maintained Node.js release, such as 22 or 24,
  is recommended.
* A local HTML project or the static output of a framework build.
* A platform supported by Playwright's Chromium build. The automated checks
  target Windows, macOS, and Ubuntu Linux. Consult the
  `Playwright system requirements <https://playwright.dev/docs/intro#system-requirements>`_
  for supported OS versions and architectures.
* Network access on the first npm installation to download Playwright's
  Chromium headless shell unless it is already cached or explicitly skipped.

Install the npm tarball
-----------------------

StyleHelper is distributed here as an npm tarball. If you are working from a
source checkout, create it from the repository root.

.. code-block:: console

   npm ci
   npm pack

In the project you want to inspect, install the tarball and start the prompt.
If this is a new scratch folder, run ``npm init -y`` before installing.

.. code-block:: console

   npm install "/path/to/stylehelper-0.1.0.tgz"
   npx --no-install stylehelper

On Windows, a local path might look like this.

.. code-block:: powershell

   npm.cmd install "C:\Downloads\stylehelper-0.1.0.tgz"
   npx.cmd --no-install stylehelper

Use ``npm.cmd`` and ``npx.cmd`` if PowerShell blocks the script shims. Use
``stylehelper.cmd`` for the same workaround with a global installation.

For a global install, run ``npm install -g /path/to/stylehelper-0.1.0.tgz``.
Then change to the folder you want to scan and run ``stylehelper``.

Browser setup
-------------

The npm installation runs Chromium setup and reuses Playwright's browser cache.
If your npm configuration disables lifecycle scripts, run the installer once
with ``npx --no-install stylehelper --install-browser``. If Linux is missing
shared libraries, use the dependency setup in :doc:`troubleshooting`.

If you already have a supported copy of Chrome or Edge, you can start
StyleHelper with ``--browser chrome`` or ``--browser msedge``. To skip the
managed Chromium download before installation, set
``PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`` in the installing shell.

.. code-block:: bash

   export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
   npm install "/path/to/stylehelper-0.1.0.tgz"
   npx --no-install stylehelper --browser chrome

.. code-block:: powershell

   $env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1"
   npm.cmd install "C:\Downloads\stylehelper-0.1.0.tgz"
   npx.cmd --no-install stylehelper --browser chrome

Next, follow :doc:`tutorials/first-scan`.
