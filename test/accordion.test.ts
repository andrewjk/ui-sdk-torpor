import "@testing-library/jest-dom/vitest";
import { getByRole, getByTestId, queryByText } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import AccordionApp from "./components/AccordionApp.torp";
import { render } from "./helpers.ts";

test("a trigger opens its panel, and one item stays open at a time", async () => {
	const { container, cleanup } = render(AccordionApp);
	const one = getByRole(container, "button", { name: "Header 1" });
	const two = getByRole(container, "button", { name: "Header 2" });
	expect(one).toHaveAttribute("aria-expanded", "false");
	expect(queryByText(container, "Content 1")).not.toBeInTheDocument();

	await userEvent.click(one);
	expect(one).toHaveAttribute("aria-expanded", "true");
	expect(queryByText(container, "Content 1")).toBeInTheDocument();
	expect(one).toHaveAttribute("aria-controls", queryByText(container, "Content 1")!.id);
	expect(getByTestId(container, "value")).toHaveTextContent("one");

	await userEvent.click(two);
	expect(queryByText(container, "Content 1")).not.toBeInTheDocument();
	expect(queryByText(container, "Content 2")).toBeInTheDocument();
	expect(getByTestId(container, "value")).toHaveTextContent("two");
	cleanup();
});

test("with `multiple`, items open independently", async () => {
	const { container, cleanup } = render(AccordionApp, { multiple: true });
	await userEvent.click(getByRole(container, "button", { name: "Header 1" }));
	await userEvent.click(getByRole(container, "button", { name: "Header 2" }));
	expect(queryByText(container, "Content 1")).toBeInTheDocument();
	expect(queryByText(container, "Content 2")).toBeInTheDocument();
	expect(getByTestId(container, "value")).toHaveTextContent("one,two");
	cleanup();
});

test("Enter and Space toggle a focused trigger", async () => {
	const { container, cleanup } = render(AccordionApp);
	getByRole(container, "button", { name: "Header 1" }).focus();
	await userEvent.keyboard("{Enter}");
	expect(queryByText(container, "Content 1")).toBeInTheDocument();
	await userEvent.keyboard(" ");
	expect(queryByText(container, "Content 1")).not.toBeInTheDocument();
	cleanup();
});
