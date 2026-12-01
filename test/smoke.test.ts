import { mount, unmount } from "@torpor/view";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import * as sdk from "../src/index.ts";

// Every root a generated entry exports, read from the entries themselves.
const src = join(import.meta.dirname, "../src");
const roots = readdirSync(src)
	.filter((file) => file.endsWith(".ts"))
	.flatMap((file) =>
		[
			...readFileSync(join(src, file), "utf8").matchAll(
				/export const (\w+): typeof parts\d+\.Root\b/g,
			),
		].map((match) => match[1]),
	);

test("the index exports the generated components", () => {
	expect(roots.length).toBeGreaterThan(50);
	for (const name of roots) {
		expect(typeof (sdk as Record<string, unknown>)[name], name).toBe("function");
	}
});

test.each(roots)("%s mounts and unmounts on its own", (name) => {
	const container = document.body.appendChild(document.createElement("div"));
	mount(container, (sdk as Record<string, any>)[name], {});
	unmount(container);
	container.remove();
});
