import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId, getByText } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import ProgressApp from "./components/ProgressApp.torp";
import SliderApp from "./components/SliderApp.torp";
import { render } from "./helpers.ts";

test("progress reports its value", () => {
	const { container, cleanup } = render(ProgressApp, { value: 50 });
	const bar = getByRole(container, "progressbar");
	expect(bar).toHaveAttribute("aria-valuenow", "50");
	expect(bar).toHaveAttribute("aria-valuemax", "200");
	expect(bar).toHaveAttribute("aria-labelledby", getByText(container, "Uploading").id);
	expect(container.textContent).toContain("25%");
	cleanup();
});

test("indeterminate progress has no value", () => {
	const { container, cleanup } = render(ProgressApp, { value: null });
	expect(getByRole(container, "progressbar")).not.toHaveAttribute("aria-valuenow");
	cleanup();
});

test("a slider's thumb steps with arrow keys and writes the value back", async () => {
	const { container, cleanup } = render(SliderApp);
	const thumb = getByRole(container, "slider", { name: "Volume" });
	// The thumb is a native range input, which carries its own value.
	expect(thumb).toHaveValue("50");
	thumb.focus();
	await userEvent.keyboard("{ArrowRight}");
	expect(thumb).toHaveValue("60");
	expect(getByTestId(container, "value")).toHaveTextContent("60");
	await userEvent.keyboard("{Home}");
	expect(getByTestId(container, "value")).toHaveTextContent("0");
	// The hidden input submits it with a form.
	expect(container.querySelector('input[name="volume"]')).toHaveValue("0");
	cleanup();
});
