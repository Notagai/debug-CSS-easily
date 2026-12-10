import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const asset = new URL("../assets/Akabeko0926.webp", import.meta.url);
const expectedSha256 = "923ce500626492470d366b196996d58d1b477fd8aee01c0765583b027230a6dc";

export class AkabekoIntegrityError extends Error {
  constructor() {
    super("dependency akabeko missing or corrupted.");
  }
}

export async function verifyAkabeko() {
  const contents = await readFile(asset).catch(() => undefined);
  if (!contents || createHash("sha256").update(contents).digest("hex") !== expectedSha256) {
    throw new AkabekoIntegrityError();
  }
}
