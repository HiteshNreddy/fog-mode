import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "..");

const LAMBDA_TARGETS = [
  {
    name: "api",
    entry: path.join(backendDir, "src", "handlers", "apiLambda.ts"),
    outDir: path.join(backendDir, "dist", "lambda", "api")
  },
  {
    name: "monitor",
    entry: path.join(backendDir, "src", "handlers", "monitorLambda.ts"),
    outDir: path.join(backendDir, "dist", "lambda", "monitor")
  }
];

async function main() {
  for (const target of LAMBDA_TARGETS) {
    fs.mkdirSync(target.outDir, { recursive: true });
    const outfile = path.join(target.outDir, "index.mjs");

    await build({
      entryPoints: [target.entry],
      outfile,
      bundle: true,
      platform: "node",
      target: "node22",
      format: "esm",
      sourcemap: true,
      minify: false,
      mainFields: ["module", "main"],
      logLevel: "warning",
      banner: {
        // Allow dynamic require in ESM bundles for transitive CJS AWS SDK internals if present
        js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);'
      }
    });

    fs.writeFileSync(
      path.join(target.outDir, "package.json"),
      JSON.stringify(
        {
          name: `fog-mode-lambda-${target.name}`,
          version: "0.1.0",
          private: true,
          type: "module"
        },
        null,
        2
      ) + "\n",
      "utf-8"
    );
  }
}

main().catch((error) => {
  console.error("Failed to bundle Fog Mode Lambda artifacts:", error);
  process.exit(1);
});
