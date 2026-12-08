/**
 * Copies Tesseract.js browser worker, core WASM-JS bundles, and English LSTM
 * traineddata from node_modules into public/tesseract/ so OCR runs completely
 * on-device and offline after first load. Runs automatically on npm postinstall.
 */
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const outDir = path.join(rootDir, "public", "tesseract");

const ASSETS = [
  {
    src: path.join(rootDir, "node_modules", "tesseract.js", "dist", "worker.min.js"),
    dest: path.join(outDir, "worker.min.js"),
  },
  {
    src: path.join(
      rootDir,
      "node_modules",
      "tesseract.js-core",
      "tesseract-core-lstm.wasm.js"
    ),
    dest: path.join(outDir, "tesseract-core-lstm.wasm.js"),
  },
  {
    src: path.join(
      rootDir,
      "node_modules",
      "tesseract.js-core",
      "tesseract-core-simd-lstm.wasm.js"
    ),
    dest: path.join(outDir, "tesseract-core-simd-lstm.wasm.js"),
  },
  {
    src: path.join(
      rootDir,
      "node_modules",
      "tesseract.js-core",
      "tesseract-core-relaxedsimd-lstm.wasm.js"
    ),
    dest: path.join(outDir, "tesseract-core-relaxedsimd-lstm.wasm.js"),
  },
  {
    src: path.join(
      rootDir,
      "node_modules",
      "@tesseract.js-data",
      "eng",
      "4.0.0_best_int",
      "eng.traineddata.gz"
    ),
    dest: path.join(outDir, "eng.traineddata.gz"),
  },
];

function copyAssets() {
  // Skip cleanly if dependencies haven't finished installing yet (e.g. partial container copy).
  const allExist = ASSETS.every((asset) => fs.existsSync(asset.src));
  if (!allExist) {
    console.warn("[copy-tesseract] Skipping: some source assets are not present yet.");
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });
  for (const asset of ASSETS) {
    fs.copyFileSync(asset.src, asset.dest);
  }
  console.log(`[copy-tesseract] Copied ${ASSETS.length} assets to public/tesseract/`);
}

copyAssets();
