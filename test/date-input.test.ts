import "@testing-library/jest-dom/vitest";
import { expect, test, vi } from "vite-plus/test";
import DateInputApp from "./components/DateInputApp.torp";
import { render } from "./helpers.ts";

const segment = (container: HTMLElement, type: string) =>
	container.querySelector<HTMLInputElement>(`input[data-type="${type}"]`)!;

function type(text: string) {
	for (const char of text) {
		document.activeElement!.dispatchEvent(
			new InputEvent("beforeinput", {
				inputType: "insertText",
				data: char,
				bubbles: true,
				cancelable: true,
			}),
		);
	}
}

test("typing over a date reports each segment it completes", () => {
	const onValueChange = vi.fn();
	const { container, cleanup } = render(DateInputApp, { which: "date", onValueChange });
	const month = segment(container, "month");
	month.focus();
	type("12252027");
	expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
		"2026-12-02",
		"2026-12-25",
		"2027-12-25",
	]);
	expect([
		segment(container, "month").value,
		segment(container, "day").value,
		segment(container, "year").value,
	]).toEqual(["12", "25", "2027"]);
	expect(segment(container, "month")).toBe(month);
	expect(container.querySelector<HTMLInputElement>('input[type="hidden"]')!.value).toBe(
		"2027-12-25",
	);
	cleanup();
});

test("typing into an unbound time input keeps what's typed", () => {
	const onValueChange = vi.fn();
	const { container, cleanup } = render(DateInputApp, { which: "time", onValueChange });
	segment(container, "hour").focus();
	type("1445");
	expect(segment(container, "hour").value).toBe("14");
	expect(segment(container, "minute").value).toBe("45");
	expect(onValueChange.mock.calls.at(-1)![0]).toBe("14:45");
	cleanup();
});

test("a bound time follows the input", () => {
	const { container, cleanup } = render(DateInputApp, { which: "bound-time" });
	segment(container, "minute").focus();
	document.activeElement!.dispatchEvent(
		new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }),
	);
	expect(container.querySelector("output")!.textContent).toBe("09:31");
	expect(segment(container, "minute").value).toBe("31");

	type("45");
	expect(container.querySelector("output")!.textContent).toBe("09:45");
	expect(segment(container, "minute").value).toBe("45");
	cleanup();
});
