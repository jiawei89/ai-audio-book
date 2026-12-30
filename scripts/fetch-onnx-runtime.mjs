// Postbuild: place the ONNX Runtime WASM files that the narration engine
// loads from /onnx/ into dist/onnx/, served same-origin next to the site.
//
// Why a postbuild step: the ~21.6 MB WASM binary never goes into the source
// tree (public/ is source). It is copied from node_modules — the version is
// pinned by package-lock — and, when node_modules lacks it, downloaded from
// the publisher's pinned jsdelivr URL and verified against the sha256 below.
//
// The page sets env.backends.onnx.wasm.wasmPaths = "/onnx/", and
// transformers.js 3.8.1 loads exactly these two files:
//   ort-wasm-simd-threaded.jsep.mjs   44,484 bytes
//   ort-wasm-simd-threaded.jsep.wasm  21,596,019 bytes
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, "dist", "onnx");
const nodeDist = join(root, "node_modules", "@huggingface", "transformers", "dist");

const version = JSON.parse(
  readFileSync(join(root, "node_modules", "@huggingface", "transformers", "package.json"), "utf8"),
).version;
const ORIGIN = `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${version}/dist`;

const FILES = [
  {
    name: "ort-wasm-simd-threaded.jsep.mjs",
    sha256: "08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9",
  },
  {
    name: "ort-wasm-simd-threaded.jsep.wasm",
    sha256: "c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39",
  },
];

function sha256Of(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function downloadPinned(name) {
  const url = `${ORIGIN}/${name}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256Of(bytes) !== FILES.find((file) => file.name === name).sha256) {
    throw new Error(`sha256 mismatch for ${name} from ${url}`);
  }
  return bytes;
}

mkdirSync(outDir, { recursive: true });

for (const file of FILES) {
  const target = join(outDir, file.name);
  if (existsSync(target) && sha256Of(readFileSync(target)) === file.sha256) continue;

  let bytes = null;
  const local = join(nodeDist, file.name);
  if (existsSync(local) && sha256Of(readFileSync(local)) === file.sha256) {
    bytes = readFileSync(local);
  } else {
    bytes = await downloadPinned(file.name);
  }
  writeFileSync(target, bytes);
  console.log(`fetch-onnx-runtime: ${file.name} -> dist/onnx/`);
}

console.log("fetch-onnx-runtime: /onnx/ runtime files are in dist");
