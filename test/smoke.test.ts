import { mount, unmount } from "@torpor/view";
import { expect, test } from "vite-plus/test";
import * as sdk from "../src/index.ts";

// Components that need props of their own to render.
const needProps = new Set(["Part", "MenuItems", "AutocompleteItems", "CommandItems", "TreeItems"]);

// Every component the index exports.
const components = Object.keys(sdk).filter(
	(name) =>
		/^[A-Z]/.test(name) &&
		!needProps.has(name) &&
		typeof (sdk as Record<string, unknown>)[name] === "function",
);

test("the index exports the components", () => {
	expect(components.length).toBeGreaterThan(300);
});

// A part outside its root says so; anything else is a bug.
test.each(components)("%s mounts and unmounts on its own", (name) => {
	const container = document.body.appendChild(document.createElement("div"));
	try {
		mount(container, (sdk as Record<string, any>)[name], {});
	} catch (error) {
		expect((error as Error).message).toMatch(/inside|must be|needs|requires|provide/i);
	} finally {
		unmount(container);
		container.remove();
	}
});
