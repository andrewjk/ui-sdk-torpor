import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId, getByText, queryByText } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import CollapsibleApp from "./components/CollapsibleApp.torp";
import { render } from "./helpers.ts";

test("the trigger toggles the panel and writes `open` back", async () => {
	const { container, cleanup } = render(CollapsibleApp);
	const trigger = getByRole(container, "button", { name: "Toggle" });
	expect(trigger).toHaveAttribute("aria-expanded", "false");
	expect(queryByText(container, "Hidden content")).not.toBeInTheDocument();

	await userEvent.click(trigger);
	expect(trigger).toHaveAttribute("aria-expanded", "true");
	expect(getByText(container, "Hidden content")).toBeInTheDocument();
	expect(getByTestId(container, "open")).toHaveTextContent("open");

	await userEvent.click(trigger);
	expect(queryByText(container, "Hidden content")).not.toBeInTheDocument();
	expect(getByTestId(container, "open")).toHaveTextContent("closed");
	cleanup();
});

test("the parent opens it through the binding", async () => {
	const { container, cleanup } = render(CollapsibleApp);
	await userEvent.click(getByText(container, "Open from outside"));
	expect(getByText(container, "Hidden content")).toBeInTheDocument();
	expect(getByRole(container, "button", { name: "Toggle" })).toHaveAttribute(
		"aria-expanded",
		"true",
	);
	cleanup();
});
