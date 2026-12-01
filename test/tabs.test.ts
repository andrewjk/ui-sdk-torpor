import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId, getByText, queryByText } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import TabsApp from "./components/TabsApp.torp";
import { render } from "./helpers.ts";

test("tabs get their roles and show the selected panel", () => {
	const { container, cleanup } = render(TabsApp);
	const list = getByRole(container, "tablist");
	expect(list).toHaveAttribute("aria-label", "Sections");
	const b = getByRole(container, "tab", { name: "Tab B" });
	expect(b).toHaveAttribute("aria-selected", "true");
	expect(getByRole(container, "tab", { name: "Tab A" })).toHaveAttribute("aria-selected", "false");
	expect(getByRole(container, "tabpanel")).toHaveTextContent("Panel B");
	expect(b).toHaveAttribute("aria-controls", getByRole(container, "tabpanel").id);
	expect(queryByText(container, "Panel A")).not.toBeInTheDocument();
	cleanup();
});

test("clicking a tab selects it and writes the bound value back", async () => {
	const log: string[] = [];
	const { container, cleanup } = render(TabsApp, { log: (value: string) => log.push(value) });
	await userEvent.click(getByRole(container, "tab", { name: "Tab A" }));
	expect(getByRole(container, "tab", { name: "Tab A" })).toHaveAttribute("aria-selected", "true");
	expect(getByRole(container, "tabpanel")).toHaveTextContent("Panel A");
	expect(getByTestId(container, "value")).toHaveTextContent("a");
	expect(log).toEqual(["a"]);
	cleanup();
});

test("arrow keys move between enabled tabs", async () => {
	const { container, cleanup } = render(TabsApp);
	getByRole(container, "tab", { name: "Tab B" }).focus();
	// A disabled tab is focusable, but focusing it selects nothing.
	await userEvent.keyboard("{ArrowRight}");
	expect(getByRole(container, "tab", { name: "Tab C" })).toHaveFocus();
	expect(getByTestId(container, "value")).toHaveTextContent("b");
	// Arrows wrap, and automatic activation selects the tab focused.
	await userEvent.keyboard("{ArrowRight}");
	expect(getByRole(container, "tab", { name: "Tab A" })).toHaveFocus();
	expect(getByTestId(container, "value")).toHaveTextContent("a");
	cleanup();
});

test("the parent controls the value", async () => {
	const { container, cleanup } = render(TabsApp);
	await userEvent.click(getByText(container, "Pick A"));
	expect(getByRole(container, "tab", { name: "Tab A" })).toHaveAttribute("aria-selected", "true");
	expect(getByRole(container, "tabpanel")).toHaveTextContent("Panel A");
	cleanup();
});
