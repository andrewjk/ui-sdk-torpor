import type { Context } from "../instance.ts";

// The value of the item a header, trigger or panel belongs to.
const ItemKey = Symbol("accordion-item");

type ItemContext = () => string;

function useItemValue($context: Context) {
	const value = $context[ItemKey] as ItemContext | undefined;
	if (!value) {
		throw new Error("Accordion headers, triggers and panels must be used inside <AccordionItem>.");
	}
	return value;
}

export { type ItemContext, ItemKey, useItemValue };
