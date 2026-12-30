// Copies koffi (calls the Windows API, see src/foreground.ts) next to the bundle: native modules cannot be bundled.
import { cpSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLUGIN_UUID } from "../src/catalog.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, `${PLUGIN_UUID}.sdPlugin`, "bin", "node_modules");
rmSync(target, { recursive: true, force: true });
for (const name of ["koffi", "@koromix/koffi-win32-x64"]) {
	const from = join(root, "node_modules", name);
	// Only what is needed at runtime, not the C++ sources and documentation.
	cpSync(from, join(target, name), { recursive: true, filter: (f) => statSync(f).isDirectory() || /\.(js|cjs|json|node)$|LICENSE/.test(f) });
	console.log(`${name} ${JSON.parse(readFileSync(join(from, "package.json"), "utf8")).version}`);
}
