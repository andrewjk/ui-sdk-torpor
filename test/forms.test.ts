import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import CheckboxApp from "./components/CheckboxApp.torp";
import RadioApp from "./components/RadioApp.torp";
import SwitchApp from "./components/SwitchApp.torp";
import { render } from "./helpers.ts";

test("a switch toggles, writes `checked` back and submits with its form", async () => {
	const { container, cleanup } = render(SwitchApp);
	const control = getByRole(container, "switch", { name: "Wi-Fi" });
	expect(control).toHaveAttribute("aria-checked", "false");

	await userEvent.click(control);
	expect(control).toHaveAttribute("aria-checked", "true");
	expect(getByTestId(container, "checked")).toHaveTextContent("on");
	const data = new FormData(container.querySelector("form")!);
	expect(data.get("wifi")).toBe("on");

	await userEvent.keyboard("{ }");
	expect(control).toHaveAttribute("aria-checked", "false");
	expect(new FormData(container.querySelector("form")!).get("wifi")).toBeNull();
	cleanup();
});

test("a checkbox shows its indicator while checked", async () => {
	const { container, cleanup } = render(CheckboxApp);
	const box = getByRole(container, "checkbox", { name: "Accept" });
	expect(box).toHaveAttribute("aria-checked", "false");
	await userEvent.click(box);
	expect(box).toHaveAttribute("aria-checked", "true");
	expect(box).toHaveTextContent("✓");
	expect(getByTestId(container, "checked")).toHaveTextContent("true");
	cleanup();
});

test("a disabled checkbox ignores presses", async () => {
	const { container, cleanup } = render(CheckboxApp, { disabled: true });
	const box = getByRole(container, "checkbox", { name: "Accept" });
	await userEvent.click(box);
	expect(box).toHaveAttribute("aria-checked", "false");
	cleanup();
});

test("a radio group selects one radio, and arrows move the selection", async () => {
	const { container, cleanup } = render(RadioApp);
	expect(getByRole(container, "radiogroup", { name: "Size" })).toBeInTheDocument();
	const medium = getByRole(container, "radio", { name: "Medium" });
	expect(medium).toHaveAttribute("aria-checked", "true");

	await userEvent.click(getByRole(container, "radio", { name: "Small" }));
	expect(getByRole(container, "radio", { name: "Small" })).toHaveAttribute("aria-checked", "true");
	expect(medium).toHaveAttribute("aria-checked", "false");
	expect(getByTestId(container, "value")).toHaveTextContent("a");

	await userEvent.keyboard("{ArrowDown}");
	expect(getByRole(container, "radio", { name: "Medium" })).toHaveFocus();
	expect(getByTestId(container, "value")).toHaveTextContent("b");
	cleanup();
});
