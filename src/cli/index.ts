#!/usr/bin/env node
import { spawn } from "node:child_process";
import { watch, type FSWatcher } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { relative, resolve, sep } from "node:path";
import { clearLine, createInterface, cursorTo } from "node:readline";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type JSHandle, type Page } from "playwright";
import type { Explanation } from "../types";
import { AkabekoIntegrityError, verifyAkabeko } from "./akabeko";
import type * as BrowserCommands from "./browser";
import { parseCommand, selectFixes } from "./commands";
import { editDeclaration, writeVerifiedEdit } from "./fix";
import { declarationLocations, type SourcePage } from "./locations";
import { initSettings, loadSettings, saveExpectation, settingsFile } from "./settings";
import { detectPage, listPages, startSite, type StylesheetPreview } from "./site";

const require = createRequire(import.meta.url);
const packageInfo: { version: string } = require("../package.json");
type Engine = typeof BrowserCommands;
type Finding = BrowserCommands.Finding & SourcePage;
type ScanReport = ReturnType<Engine["scan"]>;
type Site = Awaited<ReturnType<typeof startSite>>;
type LoadedPage = Site & { context: BrowserContext; page: Page; engine?: JSHandle<Engine> };

const commands = {
  scan: ["scan [<html path>|all]", "Scan one page or all HTML files under the current directory."],
  inspect: ["inspect <id>", "Show details for an ID from the latest scan."],
  check: ["check", "Check the expectations saved in .stylehelp."],
  fix: ["fix <ids|ranges|all> [--dry|--yolo]", "Preview verified edits, or save them with --yolo."],
  explain: ["explain <selector> <property>", "Explain the first matching element's resolved CSS."],
  expect: ["expect [--save] <selector> <property> <value>", "Check an intended value and optionally save it to .stylehelp."],
  open: ["open <html path>", "Open a local .html or .htm file."],
  reload: ["reload", "Reload the current page from disk."],
  watch: ["watch [on|off]", "Toggle or set automatic reload and scan after changes."],
  help: ["help", "Show these commands."],
  exit: ["exit", "Close StyleHelper."],
} as const;
type Command = keyof typeof commands;

const color = (code: number, value: string) => process.stdout.isTTY && !("NO_COLOR" in process.env)
  ? "\x1b[" + code + "m" + value + "\x1b[0m" : value;
const safe = (value: unknown) => String(value).replace(/[\x00-\x1f\x7f-\x9f]/g, (character) =>
  character === "\t" ? " " : "\\x" + character.charCodeAt(0).toString(16).padStart(2, "0"));
const print = (value = "") => process.stdout.write(value + "\n");
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
const printError = (error: unknown) => print(error instanceof AkabekoIntegrityError
  ? error.message : color(31, "Error") + "  " + safe(errorMessage(error)));
const displayValue = (value: string) => safe(value.trim() || "(empty)");

function help() {
  for (const [usage, description] of Object.values(commands)) {
    print("  " + usage.padEnd(41) + description);
  }
  print('\n  Example  expect ".card > p" color blue');
  print('  Quote selectors, values or paths containing spaces. An expect value can also span words.');
}

async function printExplanation(selector: string, result: Explanation, cwd: string, page: SourcePage) {
  print(color(36, safe(selector + " · " + result.property)) + "  " + displayValue(result.resolvedValue));
  if (result.cascade.declarations.length) {
    const locations = await declarationLocations(cwd, page, result);
    print("  Author declarations (★ highest-ranked when known)");
    for (const declaration of result.cascade.declarations) {
      const marker = declaration.order === result.cascade.leadingAuthorDeclaration?.order ? "★" : "·";
      const specificity = declaration.specificity ? " [" + declaration.specificity.join(",") + "]" : "";
      const layer = declaration.layer.length ? " @layer " + declaration.layer.join(".") : "";
      const location = locations.get(declaration.order) ?? declaration.stylesheet;
      const source = location ? " (" + location + ")" : "";
      print("    " + marker + " " + safe((declaration.selector ?? "inline style") + specificity + layer
        + " → " + declaration.value + (declaration.important ? " !important" : "") + source));
    }
  } else print("  No readable matching author declarations.");
  for (const diagnostic of result.diagnostics) {
    print("  " + (diagnostic.confidence === "observed" ? "Observed" : "Possible") + "  " + safe(diagnostic.message));
    for (const evidence of diagnostic.evidence) {
      print("    " + safe(evidence.subject + " · " + evidence.field + " = " + evidence.value));
    }
    for (const fix of diagnostic.suggestedFixes) print("    Try  " + safe(fix));
  }
  for (const effect of result.effects) {
    const progress = effect.progress === null ? "" : ", " + Math.round(effect.progress * 100) + "%";
    print("  Effect  " + safe((effect.name ?? effect.kind) + " (" + effect.playState + progress + ") · "
      + effect.properties.join(", ")));
  }
  for (const limitation of result.limitations) {
    print("  Limit  " + safe(limitation.message + (limitation.stylesheet ? " (" + limitation.stylesheet + ")" : "")));
    for (const fix of limitation.suggestedFixes ?? []) print("    Try  " + safe(fix));
  }
}

async function installBrowser(withDependencies: boolean) {
  const script = fileURLToPath(new URL("../scripts/install-browser.mjs", import.meta.url));
  const args = withDependencies ? [script, "--manual", "--with-deps"] : [script, "--manual"];
  process.exitCode = await new Promise<number>((accept, reject) => {
    const child = spawn(process.execPath, args, { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => accept(code ?? 1));
  });
}

async function run(channel: string | undefined, checkOnly = false) {
  const cwd = process.cwd();
  const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal, crlfDelay: Infinity });
  rl.setPrompt(color(36, "stylehelper") + " › ");
  const lines = rl[Symbol.asyncIterator]();
  let active: LoadedPage | undefined;
  let browser: Browser | undefined;
  let bundle: string | undefined;
  let findings: Finding[] = [];
  let scanMode: "page" | "project" = "page";
  const expectations = new Map<string, Map<string, BrowserCommands.Expectation>>();
  let watcher: FSWatcher | undefined;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let watching = false;
  let stopping = false;
  let promptVisible = false;
  let queue = Promise.resolve();

  function serialized(job: () => Promise<void>) {
    const task = queue.then(async () => {
      if (!stopping) await job();
    });
    queue = task.catch(() => {});
    return task;
  }

  async function closePage(loaded: LoadedPage) {
    try {
      await loaded.context.close();
    } finally {
      await loaded.close();
    }
  }

  async function load(loaded: LoadedPage) {
    await loaded.engine?.dispose().catch(() => {});
    loaded.engine = undefined;
    const response = await loaded.page.goto(loaded.url, { waitUntil: "load", timeout: 15_000 });
    if (!response?.ok()) throw new Error("Could not load " + loaded.file + " (HTTP " + (response?.status() ?? "?") + ").");
    if (new URL(loaded.page.url()).origin !== new URL(loaded.url).origin) {
      throw new Error("The HTML page redirected outside the local site.");
    }
    bundle ??= await readFile(new URL("./cli-browser.global.js", import.meta.url), "utf8");
    loaded.engine = await loaded.page.evaluateHandle(
      "(() => {\n" + bundle + "\nreturn StyleHelperTerminal;\n})()",
    ) as JSHandle<Engine>;
  }

  function ready(loaded = active) {
    if (!loaded?.engine) throw new Error(loaded ? "Reload the current page or scan another HTML file."
      : "Select a page first with scan <html path> or open <html path>.");
    return { page: loaded.page, engine: loaded.engine };
  }

  function expectationKey(selector: string, property: string) {
    return JSON.stringify([selector, property]);
  }

  function analyze(loaded: { page: Page; engine: JSHandle<Engine> }, selector: string, property: string, expected?: string) {
    return loaded.page.evaluate(
      ({ api, selector, property, expected }) => api.analyze(selector, property, expected),
      { api: loaded.engine, selector, property, expected },
    );
  }

  async function readScan(loaded: LoadedPage, settings: Awaited<ReturnType<typeof loadSettings>>) {
    const { page, engine } = ready(loaded);
    const checks = [...settings.expectationsFor(loaded.file), ...(expectations.get(loaded.file)?.values() ?? [])];
    return page.evaluate(({ api, checks }) => api.scan(checks),
      { api: engine, checks });
  }

  function printScan({ file, localStylesheet }: SourcePage, report: ScanReport) {
    print(color(36, safe(relative(cwd, file)) + " · Potential CSS issues") + "  " + report.findings.length
      + " · " + report.inspected + " elements checked");
    for (const finding of report.findings) {
      const id = findings.length;
      findings.push({ ...finding, file, localStylesheet });
      const { property, resolvedValue } = finding.result;
      print();
      print("  " + color(36, "[" + id + "] " + safe(finding.selector + " · " + property)));
      print("      Resolved  " + displayValue(resolvedValue));
      for (const reason of finding.reasons) print("      " + safe(reason));
    }
    if (report.partial) print("  Partial scan. Use explain to check a specific element or property.");
    for (const limitation of report.limitations) print("  Limit  " + safe(limitation));
  }

  function scanHint() {
    if (!findings.length) return;
    print("\n  Overrides and overflow can be intentional. Use inspect <id> for evidence or fix <id> to preview an edit.");
  }

  async function scanPage(input?: string) {
    const settings = await loadSettings(cwd);
    if (input || !active) {
      const file = input ?? await detectPage(cwd);
      if (!file) throw new Error("Choose scan <html path> for one page or scan all for the project.");
      await openPage(file);
    }
    const loaded = active!;
    const report = await readScan(loaded, settings);
    scanMode = "page";
    findings = [];
    printScan(loaded, report);
    scanHint();
  }

  async function scanProject() {
    const settings = await loadSettings(cwd);
    const files = (await listPages(cwd)).filter(settings.accepts);
    if (!files.length) throw new Error("No HTML files matched the project scan scope.");
    await ensureBrowser();
    scanMode = "project";
    findings = [];
    let scanned = 0;
    let failed = 0;
    const parallelPages = 3;
    print("Scanning " + files.length + " HTML " + (files.length === 1 ? "file" : "files") + "…");
    for (let offset = 0; offset < files.length && !stopping; offset += parallelPages) {
      const batch = files.slice(offset, offset + parallelPages);
      const reports = await Promise.allSettled(batch.map(async (file) => {
        const loaded = await createPage(file);
        try {
          return { report: await readScan(loaded, settings), source: loaded };
        } finally {
          await closePage(loaded);
        }
      }));
      for (const [index, report] of reports.entries()) {
        print();
        if (report.status === "fulfilled") {
          scanned++;
          printScan(report.value.source, report.value.report);
        } else {
          failed++;
          print("Skipped " + safe(relative(cwd, batch[index])) + " · " + safe(errorMessage(report.reason)));
        }
      }
    }
    print("\n" + scanned + " pages scanned · " + findings.length + " potential issues"
      + (failed ? " · " + failed + " pages skipped" : ""));
    scanHint();
  }

  async function checkProject() {
    const { savedExpectations } = await loadSettings(cwd);
    if (!savedExpectations.length) {
      print("No saved expectations in " + settingsFile + ".");
      return true;
    }
    const pages = new Map<string, typeof savedExpectations>();
    for (const expected of savedExpectations) {
      const entries = pages.get(expected.file);
      if (entries) entries.push(expected);
      else pages.set(expected.file, [expected]);
    }
    let passed = 0;
    let failed = 0;
    let errors = 0;
    for (const [file, entries] of pages) {
      if (stopping) break;
      let loaded: LoadedPage | undefined;
      try {
        loaded = await createPage(resolve(cwd, file));
        for (const { selector, property, value } of entries) {
          const label = safe(file + " · " + selector + " · " + property);
          try {
            const check = await analyze(ready(loaded), selector, property, value);
            if (!check.result.ok) throw new Error(check.result.message);
            if (!check.valid) throw new Error("The browser rejected the saved CSS value.");
            if (check.matches) passed++;
            else failed++;
            print(color(check.matches ? 32 : 33, check.matches ? "Pass" : "Fail") + "  " + label
              + " · expected " + displayValue(value) + " · resolved " + displayValue(check.result.resolvedValue));
          } catch (error) {
            errors++;
            print("Error  " + label + " · " + safe(errorMessage(error)));
          }
        }
      } catch (error) {
        errors += entries.length;
        print("Error  " + safe(file) + " · " + safe(errorMessage(error)));
      } finally {
        if (loaded) await closePage(loaded);
      }
    }
    print(passed + " passed · " + failed + " failed · " + errors + " errors");
    return passed === savedExpectations.length;
  }

  async function planFix(finding: Finding, staged: ReadonlyMap<string, string>) {
    const { file, selector, result: { property } } = finding;
    const expected = expectations.get(file)?.get(expectationKey(selector, property))?.value ?? finding.expected;
    if (!expected) return { skip: "Set the intended value with expect first." };

    const files = new Map(staged);
    const served = new Set<string>();
    const preview = await createPage(file, { files, served });
    try {
      const check = await analyze(ready(preview), selector, property, expected);
      if (!check.result.ok || !check.valid) return { skip: "The element or property could not be checked." };
      if (check.matches) return { skip: "The current page already matches the expected value." };
      const leading = check.result.cascade.leadingAuthorDeclaration;
      if (!check.isolatedRule || !leading?.selector || !leading.stylesheet || check.result.effects.length) {
        return { skip: "No isolated stylesheet declaration with a reliable ranking." };
      }
      const path = await preview.localStylesheet(leading.stylesheet);
      if (!path) return { skip: "The winning declaration is outside an editable local CSS file." };
      const original = await readFile(path);
      const source = files.get(path) ?? original.toString("utf8");
      const edit = editDeclaration(source, leading.selector, property, leading.value, leading.important, expected);
      if (!edit || edit.updated === source) return { skip: "No unambiguous declaration to edit in the CSS file." };
      files.set(path, edit.updated);
      served.clear();
      await load(preview);
      const verified = await analyze(ready(preview), selector, property, expected);
      if (!served.has(path) || !verified.matches) return { skip: "The proposed edit did not produce the expected value in Chromium." };
      return { path, original, edit };
    } finally {
      await closePage(preview);
    }
  }

  async function fixFindings(args: string[]) {
    const { ids, outside, save } = selectFixes(args, findings.length);
    if (!findings.length) throw new Error("Run scan to get finding IDs first.");
    if (!save) print("Dry run · add --yolo to save verified edits.");
    if (outside) print("Skipped IDs outside the latest scan.");
    const staged = new Map<string, string>();
    let changed = 0;
    for (const id of ids) {
      if (stopping) break;
      const finding = findings[id];
      const label = "[" + id + "] " + safe(finding.selector + " · " + finding.result.property
        + (scanMode === "project" ? " (" + relative(cwd, finding.file) + ")" : ""));
      try {
        const outcome = await planFix(finding, staged);
        if (!outcome.path) {
          print("Skipped  " + label + " · " + outcome.skip);
          continue;
        }
        const { path, original, edit } = outcome;
        if (save && !await writeVerifiedEdit(path, original, edit.updated)) {
          print("Skipped  " + label + " · The stylesheet changed during verification.");
          continue;
        }
        changed++;
        const location = safe(relative(cwd, path)) + ":" + edit.line;
        if (save) print(color(32, "Fixed") + "  " + label + " · " + location);
        else {
          staged.set(path, edit.updated);
          print(color(36, "Proposed") + "  " + label + " · " + location);
          for (const line of edit.before.split(/\r\n|\r|\n/)) print("  " + color(31, "- " + safe(line)));
          for (const line of edit.after.split(/\r\n|\r|\n/)) print("  " + color(32, "+ " + safe(line)));
        }
      } catch (error) {
        print("Skipped  " + label + " · " + safe(errorMessage(error)));
      }
    }
    print(changed + (save ? " fixed" : " proposed") + " · " + (ids.length - changed) + " skipped");
    if (save && changed && !stopping) {
      clearTimeout(debounce);
      if (active) await reloadPage();
      if (scanMode === "project") await scanProject();
      else await scanPage();
    }
  }

  async function reloadPage() {
    if (!active) throw new Error("Select a page first with scan <html path> or open <html path>.");
    findings = [];
    await load(active);
    print("Reloaded " + safe(relative(cwd, active.file)));
  }

  function stopWatcher() {
    clearTimeout(debounce);
    watcher?.close();
    watcher = undefined;
  }

  function startWatcher() {
    if (!active) throw new Error("Open a page before enabling watch.");
    stopWatcher();
    const current = watch(active.root, { recursive: true }, (_event, filename) => {
      if (filename?.split(sep).some((part) => part.startsWith(".") || part === "node_modules")) return;
      if (filename && !/\.(?:html?|css|[cm]?js|json|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|wasm)$/i.test(filename)) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        void serialized(async () => {
          if (watcher !== current) return;
          if (promptVisible) {
            clearLine(process.stdout, 0);
            cursorTo(process.stdout, 0);
          }
          try {
            await verifyAkabeko();
            await reloadPage();
            await scanPage();
          } catch (error) {
            printError(error);
          }
          if (promptVisible && !stopping) rl.prompt(true);
        });
      }, 250);
    });
    current.on("error", (error) => {
      if (watcher !== current) return;
      stopWatcher();
      watching = false;
      printError(error);
      if (promptVisible && !stopping) rl.prompt(true);
    });
    watcher = current;
  }

  async function ensureBrowser() {
    if (browser?.isConnected()) return browser;
    try {
      browser = await chromium.launch({ headless: true, channel, timeout: 15_000 });
      return browser;
    } catch (error) {
      if (!/Executable doesn't exist|Distribution .* is not found/i.test(errorMessage(error))) throw error;
      throw new Error(channel ? "The " + channel + " browser was not found. Install it or use managed Chromium."
        : "Chromium is missing. Run stylehelper --install-browser, then try again.");
    }
  }

  async function createPage(input: string, preview?: StylesheetPreview): Promise<LoadedPage> {
    const site = await startSite(cwd, input, preview);
    let context: BrowserContext | undefined;
    try {
      const runningBrowser = browser?.isConnected() ? browser : await ensureBrowser();
      context = await runningBrowser.newContext({ serviceWorkers: "block" });
      const loaded = { ...site, context, page: await context.newPage() };
      await load(loaded);
      return loaded;
    } catch (error) {
      try {
        await context?.close();
      } finally {
        await site.close();
      }
      throw error;
    }
  }

  async function openPage(input: string) {
    const next = await createPage(input);
    const previous = active;
    stopWatcher();
    active = next;
    findings = [];
    if (previous) await closePage(previous);
    print("Opened " + safe(relative(cwd, next.file)));
    if (watching) {
      try {
        startWatcher();
      } catch (error) {
        watching = false;
        printError(error);
      }
    }
  }

  async function command(line: string) {
    const [input, ...args] = parseCommand(line);
    if (!input) return;
    const name = input.toLowerCase() as Command;
    if (!Object.hasOwn(commands, name)) throw new Error("Unknown command. Type help for available commands.");
    if (name !== "help" && name !== "exit") await verifyAkabeko();
    const save = name === "expect" && args[0] === "--save";
    if (save) args.shift();
    const count = args.length;
    const [first, property] = args;
    const valid = {
      scan: true, inspect: count === 1, fix: count >= 1, explain: count === 2,
      expect: count >= 3, open: count >= 1, reload: count === 0,
      watch: count === 0 || (count === 1 && ["on", "off"].includes(first)),
      check: count === 0, help: count === 0, exit: count === 0,
    };
    if (!valid[name] || args.some((arg) => !arg.trim())) throw new Error("Usage  " + commands[name][0]);

    switch (name) {
      case "scan":
        if (count === 1 && first.toLowerCase() === "all") await scanProject();
        else await scanPage(count ? args.join(" ") : undefined);
        break;
      case "inspect": {
        const finding = /^\d+$/.test(first) ? findings[Number(first)] : undefined;
        if (!finding) throw new Error("No finding with that ID. Run scan and choose an ID from the results.");
        if (scanMode === "project") print("Page  " + safe(relative(cwd, finding.file)));
        await printExplanation(finding.selector, finding.result, cwd, finding);
        break;
      }
      case "check": await checkProject(); break;
      case "fix": await fixFindings(args); break;
      case "explain":
      case "expect": {
        const expected = name === "expect" ? args.slice(2).join(" ") : undefined;
        const { result, valid: supported, matches, canonical } = await analyze(ready(), first, property, expected);
        if (!result.ok) throw new Error(result.message);
        if (supported === false) throw new Error("The browser rejected that CSS value for " + result.property + ".");
        if (expected !== undefined && canonical) {
          const file = active!.file;
          const expectation = { selector: canonical, property: result.property, value: expected };
          if (save) {
            await saveExpectation(cwd, file, expectation);
            print("Saved to " + settingsFile);
          }
          let pageExpectations = expectations.get(file);
          if (!pageExpectations) {
            pageExpectations = new Map();
            expectations.set(file, pageExpectations);
          }
          pageExpectations.set(expectationKey(canonical, result.property), expectation);
          print(color(matches ? 32 : 33, matches ? "Match" : "Mismatch") + "  Expected " + displayValue(expected)
            + " · resolved " + displayValue(result.resolvedValue));
          if (matches) break;
        }
        await printExplanation(first, result, cwd, active!);
        break;
      }
      case "open": await openPage(args.join(" ")); break;
      case "reload": await reloadPage(); break;
      case "watch": {
        const enable = first ? first === "on" : !watching;
        if (enable && !watching) startWatcher();
        if (!enable) stopWatcher();
        watching = enable;
        print("Watch " + (watching ? "on · saves reload and scan the page." : "off."));
        break;
      }
      case "help": help(); break;
      case "exit": stop(); break;
    }
  }

  function stop() {
    stopping = true;
    stopWatcher();
    rl.close();
  }

  rl.on("SIGINT", stop);
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    if (checkOnly) {
      await verifyAkabeko();
      process.exitCode = await checkProject() ? 0 : 1;
      return;
    }
    print(color(36, "StyleHelper " + packageInfo.version) + " · type help for commands");
    print("Use scan <html path> for one page or scan all for the project.");
    if (terminal && !stopping) {
      promptVisible = true;
      rl.prompt();
    }
    for await (const line of { [Symbol.asyncIterator]: () => lines }) {
      if (stopping) break;
      promptVisible = false;
      try {
        await serialized(() => command(line));
      } catch (error) {
        printError(error);
      }
      if (terminal && !stopping) {
        promptVisible = true;
        rl.prompt();
      }
    }
  } finally {
    stop();
    try {
      await queue;
      if (active) await closePage(active);
    } finally {
      try {
        await browser?.close();
      } finally {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
      }
    }
  }
}

async function main(args: string[]) {
  if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
    print("Usage  stylehelper [--browser chromium|chrome|msedge]");
    print("       stylehelper --install-browser [--with-deps]");
    print("       stylehelper init");
    print("       stylehelper [--browser chromium|chrome|msedge] check");
    help();
    return;
  }
  if (args.length === 1 && args[0] === "init") {
    await verifyAkabeko();
    const created = await initSettings(process.cwd());
    print(created ? "Created " + settingsFile + " in the current directory."
      : settingsFile + " already exists in the current directory.");
    return;
  }
  if (args.length === 1 && ["--version", "-v"].includes(args[0])) {
    print(packageInfo.version);
    return;
  }
  if (args[0] === "--install-browser" && (args.length === 1 || (args.length === 2 && args[1] === "--with-deps"))) {
    const withDependencies = args.length === 2;
    if (withDependencies && process.platform !== "linux") throw new Error("--with-deps is for supported Linux distributions.");
    await verifyAkabeko();
    await installBrowser(withDependencies);
    return;
  }
  let channel: string | undefined;
  if (args[0] === "--browser") {
    [, channel] = args.splice(0, 2);
    if (!channel || !["chromium", "chrome", "msedge"].includes(channel)) {
      throw new Error("Choose chromium, chrome, or msedge after --browser.");
    }
    if (channel === "chromium") channel = undefined;
  }
  if (args.length === 1 && args[0] === "check") {
    await run(channel, true);
    return;
  }
  if (args.length) throw new Error("Start StyleHelper, then use scan <html path> to select a file. See stylehelper --help.");
  await run(channel);
}

void main(process.argv.slice(2)).catch((error) => {
  printError(error);
  process.exitCode = 1;
});
