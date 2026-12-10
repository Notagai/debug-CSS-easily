import { createReadStream } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2",
  ".ttf": "font/ttf", ".wasm": "application/wasm",
};

function inside(root: string, file: string): boolean {
  const path = relative(root, file);
  return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
}

export async function detectPage(cwd: string): Promise<string | undefined> {
  const files = (await readdir(cwd, { withFileTypes: true }))
    .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && /\.html?$/i.test(entry.name));
  return files.find((entry) => entry.name.toLowerCase() === "index.html")?.name
    ?? (files.length === 1 ? files[0].name : undefined);
}

export async function listPages(root: string): Promise<string[]> {
  const pages: string[] = [];
  async function visit(directory: string) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name.toLowerCase() === "node_modules") continue;
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && /\.html?$/i.test(entry.name)) pages.push(path);
    }
  }
  await visit(root);
  return pages.sort();
}

export type StylesheetPreview = { files: ReadonlyMap<string, string>; served: Set<string> };

export async function startSite(cwd: string, input: string, preview?: StylesheetPreview) {
  const file = await realpath(resolve(cwd, input)).catch(() => {
    throw new Error("HTML file not found: " + input);
  });
  if (!/\.html?$/i.test(file) || !(await stat(file)).isFile()) {
    throw new Error("Open a local .html or .htm file.");
  }

  const project = await realpath(cwd);
  const root = inside(project, file) ? project : dirname(file);
  const filename = relative(root, file);
  if (filename.split(sep).some((part) => part.startsWith("."))) {
    throw new Error("Choose an HTML file outside hidden files and folders.");
  }
  async function resolveAsset(pathname: string) {
    const parts = pathname.slice(1).split("/").filter(Boolean).map(decodeURIComponent);
    // Reject traversal and Windows separators, drive names and alternate data streams.
    if (!pathname.startsWith("/") || parts.some((part) => part.startsWith(".") || /[/\\:\x00]|[. ]$/.test(part))) return;
    let asset = resolve(root, ...parts);
    if (pathname.endsWith("/")) asset = resolve(asset, "index.html");
    if (!inside(root, asset)) return;
    asset = await realpath(asset);
    if (inside(root, asset) && !relative(root, asset).split(sep).some((part) => part.startsWith("."))) return asset;
  }

  const server = createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    try {
      const [pathname] = (request.url ?? "").split("?");
      const asset = await resolveAsset(pathname);
      if (!asset) {
        response.writeHead(403).end();
        return;
      }
      const info = await stat(asset);
      if (!info.isFile()) {
        response.writeHead(404).end();
        return;
      }
      const replacement = preview?.files.get(asset);
      response.writeHead(200, {
        "Content-Type": contentTypes[extname(asset).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": replacement === undefined ? info.size : Buffer.byteLength(replacement),
      });
      if (request.method === "HEAD") response.end();
      else if (replacement !== undefined) {
        preview?.served.add(asset);
        response.end(replacement);
      }
      else await pipeline(createReadStream(asset), response);
    } catch {
      if (!response.headersSent) response.writeHead(404).end();
      else response.destroy();
    }
  });
  const port = await new Promise<number>((accept, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      const address = server.address();
      if (address && typeof address !== "string") accept(address.port);
      else reject(new Error("Could not start the local HTTP server."));
    });
  });
  const base = "http://127.0.0.1:" + port;
  return {
    file,
    root,
    url: base + "/" + filename.split(sep).map(encodeURIComponent).join("/"),
    localStylesheet: async (href: string) => {
      const url = new URL(href, base);
      if (url.origin !== base || extname(url.pathname).toLowerCase() !== ".css") return;
      const asset = await resolveAsset(url.pathname).catch(() => undefined);
      if (asset && extname(asset).toLowerCase() === ".css") return asset;
    },
    close: () => new Promise<void>((accept) => {
      server.close(() => accept());
      server.closeAllConnections();
    }),
  };
}
