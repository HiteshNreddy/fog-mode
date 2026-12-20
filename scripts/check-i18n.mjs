import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.resolve(__dirname, "..", "frontend", "src", "i18n", "locales");
const sourcePath = path.join(localesDir, "en.json");

function flatten(obj, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flatten(value, full, out);
    } else if (typeof value === "string") {
      out[full] = value;
    } else {
      throw new Error(`Unexpected value type at key '${full}'`);
    }
  }
  return out;
}

function extractPlaceholders(str) {
  const matches = new Set();
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let m;
  while ((m = regex.exec(str)) !== null) {
    matches.add(m[1]);
  }
  return [...matches].sort();
}

const enFlat = flatten(JSON.parse(fs.readFileSync(sourcePath, "utf8")));
const enKeys = Object.keys(enFlat).sort();

const files = fs
  .readdirSync(localesDir)
  .filter((name) => name.endsWith(".json") && name !== "en.json")
  .sort();

if (files.length === 0) {
  console.log("i18n:check — only en.json present (0 additional locales to verify).");
  process.exit(0);
}

let failures = 0;

for (const file of files) {
  const localePath = path.join(localesDir, file);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(localePath, "utf8"));
  } catch (err) {
    console.error(`[FAIL] ${file}: invalid JSON — ${err.message}`);
    failures += 1;
    continue;
  }

  const targetFlat = flatten(parsed);
  const targetKeys = Object.keys(targetFlat).sort();
  const enSet = new Set(enKeys);
  const targetSet = new Set(targetKeys);

  const missing = enKeys.filter((k) => !targetSet.has(k));
  const extra = targetKeys.filter((k) => !enSet.has(k));
  const empty = targetKeys.filter((k) => targetFlat[k].trim().length === 0);
  const placeholderMismatches = [];

  for (const key of enKeys) {
    if (!targetSet.has(key)) continue;
    const expected = extractPlaceholders(enFlat[key]);
    const actual = extractPlaceholders(targetFlat[key]);
    if (expected.join(",") !== actual.join(",")) {
      placeholderMismatches.push({ key, expected, actual });
    }
  }

  if (missing.length || extra.length || empty.length || placeholderMismatches.length) {
    failures += 1;
    console.error(`[FAIL] ${file}:`);
    if (missing.length) console.error(`  Missing (${missing.length}): ${missing.slice(0, 12).join(", ")}`);
    if (extra.length) console.error(`  Extra (${extra.length}): ${extra.slice(0, 12).join(", ")}`);
    if (empty.length) console.error(`  Empty (${empty.length}): ${empty.slice(0, 12).join(", ")}`);
    for (const mm of placeholderMismatches.slice(0, 12)) {
      console.error(
        `  Placeholder mismatch at ${mm.key}: expected [${mm.expected.join(", ")}], got [${mm.actual.join(", ")}]`
      );
    }
  } else {
    console.log(`[PASS] ${file} (${targetKeys.length} keys, all placeholders match)`);
  }
}

if (failures > 0) {
  console.error(`\ni18n:check failed for ${failures} locale file(s).`);
  process.exit(1);
}

console.log(`\ni18n:check passed for ${files.length} locale file(s) against en.json (${enKeys.length} keys).`);
