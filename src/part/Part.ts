import type { Component, SlotRender } from "@torpor/view";
import type { PartBinding } from "../use-primitive.ts";
import PartView from "./PartView.torp";

/** `<Part>`'s props. */
type PartViewProps = {
	/** The element to render, without a `render` fill. */
	tag: string;
	/** The part, from `usePart` or `useHandlePart`. */
	part: PartBinding<any>;
	/** The user's props, merged with the part's attributes. */
	props?: Record<string, unknown>;
	/**
	 * The component's slots: a component passes its `$slots`, so its content
	 * and `render` fill reach the part. Content written inside `<Part>`
	 * replaces the component's.
	 */
	slots?: Record<string, SlotRender>;
};

/**
 * Renders a part: its element with the part's attributes merged with the
 * user's props, bound to the part, or the `render` fill, which receives
 * `$slot.props` to spread on its element, `$slot.attach` for its `onmount`,
 * and `$slot.state`. Content receives the state as `$slot.state`. A
 * component passes its own slots as `slots={$slots}`, which Torpor can't
 * forward in a template. Content written inside `<Part>` replaces the
 * component's, while its `render` fill still reaches the part. A component
 * that renders another passes `slots={$slots}` to it, and they reach the
 * other's Part in its `props`.
 *
 * @example
 * <Part tag="button" part={tab} props={rest} slots={$slots} />
 *
 * @example
 * <Part tag="span" part={value} props={rest} slots={$slots}>
 * 	<slot state={$slot.state}>{$slot.state.text}</slot>
 * </Part>
 */
const Part = ((
	props: PartViewProps,
	context: unknown,
	slots: Record<string, SlotRender> | undefined,
	...rest: unknown[]
) => {
	// A component that renders another passes its slots in that one's props,
	// which reach here in its own.
	const forwarded = props.props?.slots as Record<string, SlotRender> | undefined;
	const all =
		forwarded || props.slots || slots ? { ...forwarded, ...props.slots, ...slots } : undefined;
	return (PartView as any)(props, context, all, ...rest);
}) as Component<PartViewProps>;

export default Part;
