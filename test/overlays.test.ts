import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId, getByText, queryByText } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import DialogApp from "./components/DialogApp.torp";
import PopoverApp from "./components/PopoverApp.torp";
import { render } from "./helpers.ts";

// jsdom has no top layer, so popups would move to the body. With
// `showPopover`, they render in place, like in a browser.
HTMLElement.prototype.showPopover ??= function () {};
HTMLElement.prototype.hidePopover ??= function () {};

test("a dialog opens from its trigger and closes from its close button", async () => {
	const log: boolean[] = [];
	const { container, cleanup } = render(DialogApp, { log: (open: boolean) => log.push(open) });
	const trigger = getByRole(container, "button", { name: "Open dialog" });
	expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
	expect(queryByText(container, "Settings")).not.toBeInTheDocument();

	await userEvent.click(trigger);
	// jsdom treats a popover that isn't shown as hidden, so the dialog is
	// found by its role attribute.
	const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
	expect(dialog).toHaveAttribute("aria-modal", "true");
	expect(dialog).toHaveAttribute("aria-labelledby", getByText(container, "Settings").id);
	expect(dialog).toHaveAttribute(
		"aria-describedby",
		getByText(container, "Change your settings.").id,
	);
	expect(getByTestId(container, "open")).toHaveTextContent("open");

	await userEvent.click(getByRole(container, "button", { name: "Done", hidden: true }));
	expect(queryByText(container, "Settings")).not.toBeInTheDocument();
	expect(getByTestId(container, "open")).toHaveTextContent("closed");
	expect(log).toEqual([true, false]);
	cleanup();
});

test("Escape closes a dialog", async () => {
	const { container, cleanup } = render(DialogApp);
	await userEvent.click(getByRole(container, "button", { name: "Open dialog" }));
	await userEvent.keyboard("{Escape}");
	expect(queryByText(container, "Settings")).not.toBeInTheDocument();
	cleanup();
});

test("a popover toggles from its trigger and closes on Escape", async () => {
	const { container, cleanup } = render(PopoverApp);
	const trigger = getByRole(container, "button", { name: "Details" });
	expect(trigger).toHaveAttribute("aria-expanded", "false");
	await userEvent.click(trigger);
	expect(trigger).toHaveAttribute("aria-expanded", "true");
	expect(getByText(container, "Popover body")).toBeInTheDocument();

	await userEvent.keyboard("{Escape}");
	expect(queryByText(container, "Popover body")).not.toBeInTheDocument();
	expect(trigger).toHaveAttribute("aria-expanded", "false");
	cleanup();
});
