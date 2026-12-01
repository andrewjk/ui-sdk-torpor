// Dumps every core primitive's slot names to scripts/schemas.json, for generate.py.
import { writeFileSync } from "node:fs";
import { schemaOf } from "@ui-sdk/core/renderer";

const pkg = JSON.parse(
	await (
		await import("node:fs/promises")
	).readFile(new URL("../node_modules/@ui-sdk/core/package.json", import.meta.url)),
);
const result = {};
for (const entry of Object.keys(pkg.exports)) {
	if (!entry.startsWith("./") || entry.endsWith(".json") || entry.endsWith(".css")) continue;
	const name = entry.slice(2);
	if (["renderer", "testing"].includes(name)) continue;
	const mod = await import(`@ui-sdk/core/${name}`);
	for (const [exported, value] of Object.entries(mod)) {
		if (typeof value !== "function") continue;
		let schema;
		try {
			schema = schemaOf(value);
		} catch {
			continue;
		}
		if (!schema?.slots) continue;
		result[`${name}:${exported}`] = {
			slots: Object.keys(schema.slots),
			options: Object.keys(schema.options),
		};
	}
}
writeFileSync(new URL("./schemas.json", import.meta.url), JSON.stringify(result, null, 1));
console.log(Object.keys(result).length, "primitives");
