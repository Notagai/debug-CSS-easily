import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const npmPath = process.env.npm_execpath;
assert(npmPath, "Run this check with npm run test:package.");
const root = fileURLToPath(new URL("..", import.meta.url));
const tempRoot = await realpath(tmpdir());
const temporary = await mkdtemp(join(tempRoot, "stylehelper smoke "));
const consumer = join(temporary, "test project");
const env = {
  ...process.env,
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(temporary, "browsers"),
};
delete env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD;

function npm(args, { cwd = consumer, status = 0, input } = {}) {
  const command = spawnSync(process.execPath, [npmPath, ...args], {
    cwd, env, input, encoding: "utf8", timeout: 240_000, maxBuffer: 4 * 1024 * 1024,
  });
  if (command.error) throw command.error;
  assert.equal(command.status, status, [args.join(" "), command.stdout, command.stderr].join("\n"));
  return command.stdout;
}

function terminal(...commands) {
  return npm(["exec", "--offline", "--", "stylehelper"], { input: [...commands, "exit", ""].join("\n") });
}

function assertAkabekoFailure() {
  const message = "dependency akabeko missing or corrupted.";
  const commands = ["scan all", "inspect 0", "check", "fix all", "explain body color",
    "expect --save body color red", "open index.html", "reload", "watch off"];
  const output = terminal(...commands, "help", "exit", "scan");
  assert.match(output, /^StyleHelper .* · type help for commands/m);
  assert.match(output, /^  exit +Close StyleHelper\./m);
  assert.deepEqual(output.split(/\r?\n/).filter((line) => line.includes("dependency akabeko")),
    commands.map(() => message));
  assert.doesNotMatch(output, /Potential CSS issues|Opened |Saved to |Watch off\./);
  assert.match(npm(["exec", "--offline", "--", "stylehelper", "--help"]), /Usage  stylehelper/);
  for (const command of ["check", "init", "--install-browser"]) {
    assert.equal(npm(["exec", "--offline", "--", "stylehelper", command], { status: 1 }).trimEnd(), message);
  }
}

try {
  await mkdir(consumer);
  await writeFile(join(consumer, "package.json"), '{"name":"stylehelper-consumer","private":true}\n');
  npm(["pack", "--pack-destination", temporary], { cwd: root });
  const packages = (await readdir(temporary)).filter((name) => name.endsWith(".tgz"));
  assert.equal(packages.length, 1);
  npm(["install", "--no-audit", "--no-fund", "--foreground-scripts", join(temporary, packages[0])]);
  const installed = join(consumer, "node_modules", "stylehelper");
  const asset = join(installed, "assets", "Akabeko0926.webp");
  const intactAsset = await readFile(asset);
  assert.match(terminal("check"), /No saved expectations/);
  await rm(asset);
  assertAkabekoFailure();
  const modifiedAsset = Buffer.from(intactAsset);
  modifiedAsset[modifiedAsset.length - 1] ^= 1;
  await writeFile(asset, modifiedAsset);
  assertAkabekoFailure();
  await writeFile(asset, intactAsset);

  const fixtures = join(consumer, "terminal fixtures");
  await cp(join(installed, "examples", "terminal"), fixtures, { recursive: true });
  const cssFile = join(fixtures, "styles.css");
  const original = await readFile(cssFile, "utf8");

  assert.match(npm(["exec", "--offline", "--", "stylehelper", "init"]), /Created \.stylehelp/);
  const otherPage = process.platform === "win32" ? "terminal fixtures\\layer order.html"
    : "terminal fixtures/layer order.html";
  const preview = terminal("scan all", "inspect 2", `scan "${otherPage}"`, "explain #label color",
    'scan "terminal fixtures/index.html"', 'expect --save "#message" color blue', "fix 0", "check");
  assert.match(preview, /2 pages scanned/);
  assert.match(preview, /layer order\.html:8/);
  assert.match(preview, /styles\.css:6/);
  assert.match(preview, /\+ color: blue;/);
  assert.match(preview, /0 passed · 1 failed/);
  assert.equal(await readFile(cssFile, "utf8"), original);
  assert.match(npm(["exec", "--offline", "--", "stylehelper", "check"], { status: 1 }), /1 failed/);

  const saved = terminal("scan all", "fix 0-8 --yolo");
  assert.match(saved, /1 fixed/);
  assert.equal(await readFile(cssFile, "utf8"), original.replace("color: red", "color: blue"));
  assert.match(npm(["exec", "--offline", "--", "stylehelper", "check"]), /1 passed · 0 failed/);
  console.log(`Packed StyleHelper CLI passed on ${process.platform} with Node ${process.version}.`);
} finally {
  const resolved = await realpath(temporary);
  assert.equal(dirname(resolved), tempRoot);
  await rm(resolved, { recursive: true, force: true, maxRetries: 3 });
}
