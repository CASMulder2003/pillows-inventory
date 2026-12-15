// Run locally only. The site receives ciphertext. The code stays with the reviewer.
import { randomBytes } from "node:crypto";
import { readFile, writeFile, realpath } from "node:fs/promises";
import { dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readInterior } from "../src/data/interior.js";
import { reviewKey, sealReview, decryptReview } from "../src/data/reviewKey.js";

const [input, output] = process.argv.slice(2);
const root = fileURLToPath(new URL("../", import.meta.url));
if (!input || !output) throw new Error("Supply paths to a review and a new code file outside this repository.");
for (const path of [await realpath(input), await realpath(dirname(output))]) {
  const rel = relative(root, path);
  if (rel !== ".." && !rel.startsWith(".." + sep)) throw new Error("Use a private folder outside the project.");
}
const pack = readInterior(await readFile(input, "utf8"));
const text = JSON.stringify(pack);
const code = randomBytes(16).toString("hex").toUpperCase().match(/.{8}/g).join("-");
const key = await reviewKey(code);
const sealed = await sealReview(text, key);
if (await decryptReview(sealed, key) !== text) throw new Error("Review verification failed.");
await writeFile(output, code + "\n", { flag: "wx", mode: 0o600 });
await writeFile(new URL("../src/data/amsterdam.bin", import.meta.url), sealed);
console.log("Prepared and verified", pack.products.length, "specifications.");
