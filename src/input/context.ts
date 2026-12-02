import type { inputGroup } from "@ui-sdk/core/input";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type InputGroupContext = PrimitiveHandle<typeof inputGroup>;

const InputGroupKey = Symbol("input-group");

function useInputGroup($context: Context, part: string) {
	const context = $context[InputGroupKey] as InputGroupContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <InputGroup>.`);
	}
	return context;
}

export { type InputGroupContext, InputGroupKey, useInputGroup };
