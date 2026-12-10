import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import picomatch from "picomatch";
import type { Expectation } from "./browser";
import { writeVerifiedEdit } from "./fix";

export const settingsFile = ".stylehelp";
type SavedExpectation = Expectation & { file: string };
type Settings = { include: string[]; ignore: string[]; expectations: SavedExpectation[] };
const defaultSettings = (): Settings => ({ include: ["**/*.html", "**/*.htm"], ignore: [], expectations: [] });

function fileInProject(root: string, file: string) {
  const name = relative(root, file);
  if (isAbsolute(name) || name === ".." || name.startsWith(".." + sep) || !/\.html?$/i.test(name)) return;
  return name.split(sep).join("/");
}

function parseSettings(root: string, input: Buffer): Settings {
  const data: unknown = JSON.parse(input.toString("utf8").replace(/^\uFEFF/, ""));
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Use a JSON object.");
  const { include, ignore, expectations, ...unknown } = data as Partial<Settings>;
  const extra = Object.keys(unknown);
  if (extra.length) throw new Error("Unknown options: " + extra.join(", ") + ".");

  const settings = defaultSettings();
  for (const [name, value] of [["include", include], ["ignore", ignore]] as const) {
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((pattern) => typeof pattern !== "string" || !pattern.trim())) {
      throw new Error(name + " must be an array of nonempty glob strings.");
    }
    settings[name] = value;
  }
  if (expectations === undefined) return settings;
  if (!Array.isArray(expectations)) throw new Error("expectations must be an array.");
  settings.expectations = expectations.map((entry, index) => {
    if (!entry || ![entry.file, entry.selector, entry.property, entry.value].every(
      (value) => typeof value === "string" && value.trim(),
    )) throw new Error("Expectation " + (index + 1) + " needs file, selector, property, and value strings.");
    const inputPath = entry.file.replaceAll("\\", "/");
    const file = !/^(?:\/|[a-z]:)/i.test(inputPath) && fileInProject(root, resolve(root, inputPath));
    if (!file) throw new Error("Expectation " + (index + 1) + " needs an HTML path within the project.");
    return { file, selector: entry.selector, property: entry.property, value: entry.value };
  });
  return settings;
}

async function readSettings(root: string) {
  const file = join(root, settingsFile);
  try {
    const original = await readFile(file);
    return { file, original, settings: parseSettings(root, original) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { file, settings: defaultSettings() };
    throw new Error(settingsFile + " — " + (error instanceof Error ? error.message : String(error)));
  }
}

function serialize(settings: Settings) {
  return JSON.stringify(settings, null, 2) + "\n";
}

export async function initSettings(root: string) {
  try {
    await writeFile(join(root, settingsFile), serialize(defaultSettings()), { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

export async function loadSettings(root: string) {
  const { settings } = await readSettings(root);
  // Match extensions case-insensitively, as the HTML file discovery does.
  const fileOptions = { nocase: true };
  const included = picomatch(settings.include, fileOptions);
  const ignored = picomatch(settings.ignore, fileOptions);
  return {
    savedExpectations: settings.expectations,
    accepts(file: string) {
      const name = fileInProject(root, file);
      return Boolean(name && included(name) && !ignored(name));
    },
    expectationsFor(file: string) {
      const name = fileInProject(root, file);
      return settings.expectations.filter((expected) => name === expected.file
        || (process.platform === "win32" && name?.toLowerCase() === expected.file.toLowerCase()));
    },
  };
}

export async function saveExpectation(root: string, page: string, expectation: Expectation) {
  const name = fileInProject(root, page);
  if (!name) throw new Error("Only pages inside the project can save expectations to " + settingsFile + ".");
  const { file, original, settings } = await readSettings(root);
  const existing = settings.expectations.findIndex((entry) => entry.file === name
    && entry.selector === expectation.selector && entry.property === expectation.property);
  if (existing < 0) settings.expectations.push({ file: name, ...expectation });
  else settings.expectations[existing] = { file: name, ...expectation };
  const updated = serialize(settings);
  if (!original) await writeFile(file, updated, { flag: "wx" });
  else if (!await writeVerifiedEdit(file, original, updated)) {
    throw new Error(settingsFile + " changed while saving. Try the command again.");
  }
}
