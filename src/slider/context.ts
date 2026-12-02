import type { slider } from "@ui-sdk/core/slider";
import type { useFieldControl } from "../field/context.ts";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type SliderContext = PrimitiveHandle<typeof slider> & {
	// The field a single thumb's input joins. A range joins it on the root instead.
	field: () => ReturnType<typeof useFieldControl>;
};

const SliderKey = Symbol("slider");

function useSlider($context: Context, part: string) {
	const context = $context[SliderKey] as SliderContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <Slider>.`);
	}
	return context;
}

export { type SliderContext, SliderKey, useSlider };
