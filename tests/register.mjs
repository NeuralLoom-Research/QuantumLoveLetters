// Lets the test runner import the site's TypeScript as it is written: "@/"
// aliases, extensionless paths, JSON. Uses the compiler already installed here.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const TRY = ["", ".ts", ".tsx", "/index.ts"];

registerHooks({
  resolve(specifier, context, next) {
    const from = context.parentURL?.startsWith("file:") ? path.dirname(fileURLToPath(context.parentURL)) : SRC;
    const base = specifier.startsWith("@/") ? path.join(SRC, specifier.slice(2)) : specifier.startsWith(".") ? path.resolve(from, specifier) : null;
    const file = base && TRY.map((t) => base + t).find((f) => /\.(tsx?|json|mjs)$/.test(f) && existsSync(f));
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith(".json") && url.startsWith("file:")) return { format: "module", shortCircuit: true, source: `export default ${readFileSync(fileURLToPath(url), "utf8")}` };
    if (!/\.tsx?$/.test(url)) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), { compilerOptions: { target: "ES2022", module: "ESNext", jsx: "react-jsx" } });
    return { format: "module", shortCircuit: true, source: outputText };
  },
});
