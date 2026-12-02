import { createParts } from "../../../src/primitive.ts";
import { searchField } from "./search-field.ts";

const parts = createParts(searchField, { input: "input", clear: "button" });

export const SearchField = parts.Root;
export const SearchFieldInput = parts.Input;
export const SearchFieldClear = parts.Clear;
