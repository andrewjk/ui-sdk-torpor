import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import GroupsApp from "./components/GroupsApp.torp";
import { render } from "./helpers.ts";

test("toggles inside a toggle group share its value", async () => {
	const { container, cleanup } = render(GroupsApp);
	const bold = getByRole(container, "button", { name: "Bold" });
	const italic = getByRole(container, "button", { name: "Italic" });
	expect(bold).toHaveAttribute("aria-pressed", "true");
	expect(italic).toHaveAttribute("aria-pressed", "false");

	await userEvent.click(italic);
	expect(italic).toHaveAttribute("aria-pressed", "true");
	expect(getByTestId(container, "formats")).toHaveTextContent("bold,italic");

	// Arrow keys move between the group's toggles.
	await userEvent.keyboard("{ArrowLeft}");
	expect(bold).toHaveFocus();
	cleanup();
});

test("checkboxes inside a checkbox group add their values to it", async () => {
	const { container, cleanup } = render(GroupsApp);
	await userEvent.click(getByRole(container, "checkbox", { name: "Pear" }));
	expect(getByRole(container, "checkbox", { name: "Pear" })).toHaveAttribute(
		"aria-checked",
		"true",
	);
	expect(getByTestId(container, "fruits")).toHaveTextContent("pear");
	// The group keeps its value in the order of its checkboxes.
	await userEvent.click(getByRole(container, "checkbox", { name: "Apple" }));
	expect(getByTestId(container, "fruits")).toHaveTextContent("apple,pear");
	cleanup();
});
