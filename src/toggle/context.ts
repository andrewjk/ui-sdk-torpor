import { toggle as togglePrimitive, type toggle, type toggleGroup } from "@ui-sdk/core/toggle";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";
import { findHandle } from "../instance.ts";

type ToggleContext = PrimitiveHandle<typeof toggle>;
type ToggleGroupContext = PrimitiveHandle<typeof toggleGroup>;

const ToggleGroupKey = Symbol("toggle-group");

/** The group a toggle belongs to, if any. */
function useToggleGroup($context: Context) {
	return ($context[ToggleGroupKey] as ToggleGroupContext | undefined) ?? null;
}

function useToggle($context: Context) {
	const toggle = findHandle($context, togglePrimitive) as ToggleContext | undefined;
	if (!toggle) {
		throw new Error("<ToggleIcon> must be used inside <Toggle>.");
	}
	return toggle;
}

export { type ToggleContext, type ToggleGroupContext, ToggleGroupKey, useToggle, useToggleGroup };
