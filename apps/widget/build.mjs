// Builds the chat button (v1/loader.js) and the chat window (window/) into dist, or into the folder that is given,
// and checks the button's size.
import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const outdir = resolve(process.argv[2] ?? fileURLToPath(new URL("dist", import.meta.url)));
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
await rm(outdir, { recursive: true, force: true });

const shared = {
  absWorkingDir: process.cwd(),
  bundle: true,
  minify: true,
  outdir,
  // Phones from about 2020. This changes how the code is written; functions they don't have stay missing.
  target: ["chrome80", "firefox78", "safari14"],
  supported: { destructuring: true }, // Safari 14 knows it, but for a rare form that we don't use
};
await build({
  ...shared,
  entryPoints: { "v1/loader": "loader/main.ts" },
  format: "iife",
  define: { VERSION: JSON.stringify(process.env.VERSION ?? "dev") },
});
await build({
  ...shared,
  entryPoints: [
    { in: "window/main.tsx", out: "window/window" },
    { in: "window/window.css", out: "window/window" },
  ],
  format: "esm",
  jsx: "automatic",
  jsxImportSource: "preact",
});

const limit = 10 * 1024;
for (const file of ["v1/loader.js", "window/window.js", "window/window.css"]) {
  const bytes = await readFile(`${outdir}/${file}`);
  const small = gzipSync(bytes).length;
  console.log(`${file}: ${bytes.length} bytes, ${small} gzipped`);
  // Every page of every website loads this one, so it must stay small.
  if (file === "v1/loader.js" && small > limit) {
    console.error(`The button is over ${limit} bytes gzipped.`);
    process.exitCode = 1;
  }
}
