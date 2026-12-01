// The `.torp` files `vp pack` copies into dist import the TypeScript modules
// beside them by their `.ts` names, which dist has as `.js`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dist = new URL("../dist", import.meta.url).pathname;
for (const file of readdirSync(dist, { recursive: true, encoding: "utf8" })) {
	if (!file.endsWith(".torp")) continue;
	const path = join(dist, file);
	const source = readFileSync(path, "utf8");
	const rewritten = source.replace(/(from\s+"\.{1,2}\/[^"]+)\.ts"/g, '$1.js"');
	if (rewritten !== source) writeFileSync(path, rewritten);
}
