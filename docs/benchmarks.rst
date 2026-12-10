Performance and benchmarking
============================

No controlled numerical performance results are published for this
version. The following method makes measurements reproducible without
mistaking a design limit for a measured result.

What is bounded?
----------------

Automatic page scanning checks 23 selected properties and stops at 150
inspected layout elements, 100 heuristic findings or a 2.5-second
browser-side time budget. Checks occur between operations, so a single
slow inspection can exceed the budget. Saved expectations run separately.
The limits exclude browser launch, navigation, source lookup, terminal
output, package installation and other orchestration. Project scanning
processes up to three pages concurrently.

Measure end-to-end
------------------

Use a fresh scratch project with the installed tarball and the example
fixture copied from node_modules/stylehelper/examples/terminal. Run this
from that project on a shell with the local executable available:

.. code-block:: bash

   printf 'scan terminal-fixtures/index.html\nexit\n' |
     time npx --no-install stylehelper

PowerShell equivalent:

.. code-block:: powershell

   Measure-Command {
     @('scan terminal-fixtures/index.html', 'exit') |
       npx.cmd --no-install stylehelper | Out-Host
   }

These measure startup, navigation, scanning, output and shutdown together.
Run one warm-up, then at least five independent repetitions. Keep the page,
browser, runtime and machine constant. Report median and range; for larger
samples report p95 and the sample count. Do not mix cold browser launch
with warm session command timings.

Measure the browser API
-----------------------

In an application that imports StyleHelper, execute after styles and the
target have loaded:

.. code-block:: javascript

   import { explain } from "stylehelper";
   for (let i = 0; i < 20; i++) explain("#message", "color");
   const samples = [];
   for (let i = 0; i < 100; i++) {
     const start = performance.now();
     const result = explain("#message", "color");
     if (!result.ok) throw new Error(result.message);
     samples.push(performance.now() - start);
   }
   samples.sort((a, b) => a - b);
   console.log({ n: samples.length,
     medianMs: (samples[49] + samples[50]) / 2,
     p95Ms: samples[94] });

Browser timer resolution may make very short calls appear as zero; measure
batches and divide when necessary. Do not modify the page between trials
unless measuring that workload intentionally.

Reporting checklist
-------------------

Record commit, Node and browser versions, operating system, CPU/RAM,
fixture HTML and CSS size, element and stylesheet counts, warm-up method,
sample count, workload, partial-scan status, and timings. Distinguish
headless page launch, one explanation, scan, expectation checks and fix
verification. The 142,962-byte Akabeko image is read and hashed before
operational commands; measure this separately if profiling overhead.
Do not present the scan time budget as a guaranteed end-to-end latency.
