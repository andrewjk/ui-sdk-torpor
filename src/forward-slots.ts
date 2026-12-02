import type { Component, SlotRender } from "@torpor/view";

/** The `slots` prop that `forwardSlots` adds. */
type ForwardedSlots = {
	/** Slots from the parent component, under the component's own. */
	slots?: Record<string, SlotRender>;
};

/**
 * Wraps `component` so it takes a `slots` prop: the slots it renders, under
 * the content written inside it. Torpor can't forward a component's `$slots`
 * to a child in a template, so a component passes them as `slots={$slots}`.
 */
function forwardSlots<Props>(component: Component<Props>): Component<Props & ForwardedSlots> {
	return ((
		props: Props & ForwardedSlots,
		context: unknown,
		slots: Record<string, SlotRender> | undefined,
		...rest: unknown[]
	) =>
		(component as any)(
			props,
			context,
			props.slots && slots ? { ...props.slots, ...slots } : (props.slots ?? slots),
			...rest,
		)) as Component<Props & ForwardedSlots>;
}

export { type ForwardedSlots, forwardSlots };
