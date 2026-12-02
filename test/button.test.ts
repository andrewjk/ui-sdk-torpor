import "@testing-library/jest-dom/vitest";
import { expect, test } from "vite-plus/test";
import { withSource } from "../src/observe.ts";
import ButtonApp from "./components/ButtonApp.torp";
import LinkButtonApp from "./components/LinkButtonApp.torp";
import { render } from "./helpers.ts";

test("renders a button with the part's attributes and the user's", () => {
	const { container, cleanup } = render(ButtonApp, { log: () => {} });
	const button = container.querySelector("button")!;
	expect(button).toHaveTextContent("Save");
	expect(button).toHaveAttribute("type", "button");
	expect(button).toHaveClass("primary");
	expect(button).toHaveAttribute("aria-label", "Save it");
	cleanup();
});

test("a press hands the handler its event and how the button was pressed", () => {
	const log: string[] = [];
	const { container, cleanup } = render(ButtonApp, { log: (entry: string) => log.push(entry) });
	withSource("agent", () => container.querySelector("button")!.click());
	expect(log).toEqual(["click:agent"]);
	cleanup();
});

test("a `render` fill renders another element with the part's attributes", () => {
	const { container, cleanup } = render(LinkButtonApp);
	const link = container.querySelector("a[href='/docs']")!;
	expect(link).toHaveTextContent("Docs");
	// A link stays a link: only other elements take the button role.
	expect(link).not.toHaveAttribute("role");
	expect(link).toHaveAttribute("data-slot", "button");
	const tab = container.querySelector("a[href='#a']")!;
	expect(tab).toHaveAttribute("role", "tab");
	// The fill receives the part's state as `$slot.state`.
	expect(tab).toHaveTextContent("Selected");
	// Props the parts take for themselves aren't attributes.
	expect(tab).not.toHaveAttribute("value");
	expect(container.querySelector("[data-slot='tabs']")).not.toHaveAttribute("defaultValue");
	cleanup();
});
