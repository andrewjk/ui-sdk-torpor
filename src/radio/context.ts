import type { radioGroup } from "@ui-sdk/core/radio";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type RadioGroupContext = PrimitiveHandle<typeof radioGroup>;

const RadioGroupKey = Symbol("radio-group");
// The value of the radio a part is in.
const RadioKey = Symbol("radio");
// The field the group joined, so a radio joins only a field of its own.
const GroupFieldKey = Symbol("radio-group-field");

function useRadioGroup($context: Context) {
	const context = $context[RadioGroupKey] as RadioGroupContext | undefined;
	if (!context) {
		throw new Error("Radio group parts must be used inside <RadioGroup>.");
	}
	return context;
}

export { GroupFieldKey, type RadioGroupContext, RadioGroupKey, RadioKey, useRadioGroup };
