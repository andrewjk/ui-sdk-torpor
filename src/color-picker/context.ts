import type { ColorChannel } from "@ui-sdk/core/color-picker";
import type { Context } from "../instance.ts";

// The channels an area or a slider edits, for the thumb and canvas inside it.
type ChannelsContext = () => {
	id?: string;
	x?: ColorChannel;
	y?: ColorChannel;
	channel?: ColorChannel;
	orientation?: "horizontal" | "vertical";
};

const none: ChannelsContext = () => ({});

const AreaKey = Symbol("color-picker-area");
const SliderKey = Symbol("color-picker-slider");

const provideArea = ($context: Context, channels: ChannelsContext) =>
	($context[AreaKey] = channels);
const provideSlider = ($context: Context, channels: ChannelsContext) =>
	($context[SliderKey] = channels);
const useArea = ($context: Context) => ($context[AreaKey] as ChannelsContext | undefined) ?? none;
const useSlider = ($context: Context) =>
	($context[SliderKey] as ChannelsContext | undefined) ?? none;

export { provideArea, provideSlider, useArea, useSlider };
