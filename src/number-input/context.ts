import type { numberInput } from "@ui-sdk/core/number-input";
import type { useFieldControl } from "../field/context.ts";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type NumberInputContext = PrimitiveHandle<typeof numberInput> & {
	field: ReturnType<typeof useFieldControl>;
};

const NumberInputKey = Symbol("number-input");

function useNumberInput($context: Context, part: string) {
	const context = $context[NumberInputKey] as NumberInputContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <NumberInput>.`);
	}
	return context;
}

export { type NumberInputContext, NumberInputKey, useNumberInput };
