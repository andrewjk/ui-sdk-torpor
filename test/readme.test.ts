import { getByPlaceholderText, getByRole, queryByRole } from "@testing-library/dom";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vite-plus/test";
import Search from "./components/search-field/Search.torp";
import { render } from "./helpers.ts";

test("the README's search field example works", async () => {
	const { container, cleanup } = render(Search);
	const input = getByPlaceholderText(container, "Search");
	expect(queryByRole(container, "button", { name: "Clear" })).not.toBeInTheDocument();

	await userEvent.type(input, "torpor");
	const clear = getByRole(container, "button", { name: "Clear" });
	expect(clear).toHaveAttribute("type", "button");

	await userEvent.click(clear);
	expect(input).toHaveValue("");
	expect(queryByRole(container, "button", { name: "Clear" })).not.toBeInTheDocument();
	cleanup();
});
