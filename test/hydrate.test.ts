import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId, queryByText } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { hydrate, unmount } from "@torpor/view";
import torpor from "@torpor/unplugin/vite";
import { createServer } from "vite";
import { afterAll, expect, test } from "vite-plus/test";
import ButtonApp from "./components/ButtonApp.torp";
import SwitchApp from "./components/SwitchApp.torp";
import TabsApp from "./components/TabsApp.torp";

// A Vite server that compiles components for the server, to render the HTML
// that the client build then hydrates.
const vite = await createServer({
	configFile: false,
	root: process.cwd(),
	plugins: [torpor()],
	server: { middlewareMode: true, hmr: false, ws: false },
	appType: "custom",
	logLevel: "silent",
});
afterAll(() => vite.close());

// Renders a test component on the server and hydrates it in the document.
async function renderAndHydrate(name: string, client: any, props: Record<string, unknown> = {}) {
	const server = (await vite.ssrLoadModule(`/test/components/${name}.torp`)).default;
	const { body } = await server(props, undefined, undefined);
	const container = document.body.appendChild(document.createElement("div"));
	container.innerHTML = body;
	const html = container.innerHTML;
	hydrate(container, client, props);
	return {
		container,
		html,
		cleanup: () => {
			unmount(container);
			container.remove();
		},
	};
}

test("hydrating keeps the server's elements and ids", async () => {
	const { container, html, cleanup } = await renderAndHydrate("TabsApp", TabsApp);
	expect(html).toContain('role="tab"');
	const b = getByRole(container, "tab", { name: "Tab B" });
	const [, id] = html.match(/id="(ui-sdk-t-s\d+-tab-b)"/)!;
	expect(b.id).toBe(id);
	expect(b).toHaveAttribute("aria-selected", "true");
	expect(getByRole(container, "tabpanel")).toHaveAttribute("aria-labelledby", id);
	// The id comments are gone, and nothing was rendered twice.
	expect(container.innerHTML).not.toContain("t-id:");
	expect(container.querySelectorAll('[role="tab"]')).toHaveLength(3);
	cleanup();
});

test("hydrated parts respond, and drop the server's attributes as they change", async () => {
	const log: (string | null)[] = [];
	const { container, cleanup } = await renderAndHydrate("TabsApp", TabsApp, {
		log: (value: string | null) => log.push(value),
	});
	const a = getByRole(container, "tab", { name: "Tab A" });
	const b = getByRole(container, "tab", { name: "Tab B" });
	await userEvent.click(a);
	expect(a).toHaveAttribute("aria-selected", "true");
	expect(a).toHaveAttribute("data-selected", "");
	expect(b).toHaveAttribute("aria-selected", "false");
	expect(b).not.toHaveAttribute("data-selected");
	expect(b).toHaveAttribute("tabindex", "-1");
	expect(getByRole(container, "tabpanel")).toHaveTextContent("Panel A");
	expect(queryByText(container, "Panel B")).not.toBeInTheDocument();
	expect(getByTestId(container, "value")).toHaveTextContent("a");
	expect(log).toEqual(["a"]);
	cleanup();
});

test("a hydrated button keeps the user's attributes and handles presses", async () => {
	const log: string[] = [];
	const { container, html, cleanup } = await renderAndHydrate("ButtonApp", ButtonApp, {
		log: (entry: string) => log.push(entry),
	});
	expect(html).toMatch(/<button [^>]*class="primary"/);
	const button = getByRole(container, "button", { name: "Save it" });
	expect(button).toHaveAttribute("type", "button");
	expect(button).toHaveClass("primary");
	await userEvent.click(button);
	expect(log).toHaveLength(1);
	expect(container.querySelectorAll("button")).toHaveLength(1);
	cleanup();
});

test("a hydrated switch toggles and submits with its form", async () => {
	const { container, html, cleanup } = await renderAndHydrate("SwitchApp", SwitchApp);
	expect(html).toContain('role="switch"');
	const control = getByRole(container, "switch", { name: "Wi-Fi" });
	expect(control).toHaveAttribute("aria-checked", "false");
	expect(container.querySelectorAll("input")).toHaveLength(1);
	await userEvent.click(control);
	expect(control).toHaveAttribute("aria-checked", "true");
	expect(getByTestId(container, "checked")).toHaveTextContent("on");
	expect(new FormData(container.querySelector("form")!).get("wifi")).toBe("on");
	await userEvent.click(control);
	expect(control).toHaveAttribute("aria-checked", "false");
	expect(new FormData(container.querySelector("form")!).get("wifi")).toBeNull();
	cleanup();
});
