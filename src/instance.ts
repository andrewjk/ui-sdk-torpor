// The rendering contract's way to find an instance: a root provides its
// instance under the primitive, in `$context`, and `usePart` given the
// primitive uses the nearest one. Torpor's context is the component's
// `$context`, which every helper here takes first.
import type { Primitive, PropsOf, SlotName } from "@ui-sdk/core";
import { schemaOf } from "@ui-sdk/core/renderer";
import {
	type Part,
	type Portal,
	type PrimitiveHandle,
	primitives,
	useHandlePart,
} from "./use-primitive.ts";

/** A component's `$context`. */
type Context = Record<PropertyKey, any>;

// The context key a root provides its instance under, one per primitive.
const instanceKeys = new WeakMap<Primitive, symbol>();
// The context key the slots others take props `from` provide them under.
const aroundKeys = new WeakMap<object, symbol>();

function keyOf(keys: WeakMap<object, symbol>, owner: object, label: string) {
	let key = keys.get(owner);
	if (!key) {
		key = Symbol(label);
		keys.set(owner, key);
	}
	return key;
}

/** The context key `primitive`'s nearest instance is provided under. */
const instanceKeyOf = (primitive: Primitive): symbol =>
	keyOf(instanceKeys, primitive, `${primitive.name ?? "primitive"}-instance`);

/** Makes `handle` the nearest instance of `primitive` for the parts inside the component. */
function provideInstance<P extends Primitive>(
	context: Context,
	primitive: P,
	handle: PrimitiveHandle<P>,
): void {
	context[instanceKeyOf(primitive)] = handle;
}

/** The nearest instance of `primitive`, which a root provided. Throws outside one. */
function useHandle<P extends Primitive>(context: Context, primitive: P): PrimitiveHandle<P> {
	const handle = context[instanceKeyOf(primitive)] as PrimitiveHandle<P> | undefined;
	if (!handle) {
		throw new Error(`A ${primitive.name} part must be used inside its root.`);
	}
	return handle;
}

/** The nearest instance of `primitive`, or nothing outside one. */
function findHandle<P extends Primitive>(
	context: Context,
	primitive: P,
): PrimitiveHandle<P> | undefined {
	return context[instanceKeyOf(primitive)] as PrimitiveHandle<P> | undefined;
}

/**
 * Renders one part written by hand: subscribes it to its instance, like
 * the part a `<Part>` renders. `owner` is `usePrimitive`'s handle, or the
 * primitive, whose nearest instance it uses. `slotProps` is a getter of the
 * slot's props, and `portal`, from `portalTo`, moves a popup into its container.
 *
 * @example
 * const star = usePart($context, rating, "star", () => ({ value: $props.value }))
 */
function usePart<P extends Primitive, S extends SlotName<P>>(
	context: Context,
	owner: P | PrimitiveHandle<P>,
	slot: S,
	slotProps?: () => PropsOf<P, S>,
	portal?: Portal,
): Part<P, S> {
	const handle = typeof owner === "function" ? useHandle(context, owner) : owner;
	const primitive = typeof owner === "function" ? owner : primitives.get(handle.instance);
	if (primitive) {
		provideProps(
			context,
			primitive,
			slot,
			slotProps as (() => Record<string, unknown>) | undefined,
		);
	}
	return useHandlePart(handle, slot, slotProps, portal);
}

// The slots whose props a nested part takes `from` them, by primitive.
const providers = new WeakMap<Primitive, Set<string>>();

/** The props of the parts around one, by slot, as getters. */
type Around = Record<string, () => Record<string, unknown>>;

/** The context key the slots of `primitive`'s schema are provided under. */
const aroundKeyOf = (primitive: Primitive): symbol =>
	keyOf(aroundKeys, schemaOf(primitive), `${primitive.name ?? "primitive"}-around`);

/** The props of the parts around this component, which nested parts read `from`. */
function aroundOf(context: Context, primitive: Primitive): Around {
	return (context[aroundKeyOf(primitive)] as Around | undefined) ?? {};
}

// Like a generated part, one written by hand provides its props to the parts
// inside it that take them `from` its slot.
function provideProps(
	context: Context,
	primitive: Primitive,
	slot: string,
	slotProps?: () => Record<string, unknown>,
) {
	const schema = schemaOf(primitive);
	let slots = providers.get(primitive);
	if (!slots) {
		slots = new Set(
			Object.values(schema.slots).flatMap((props) =>
				Object.values(props as Record<string, unknown>).flatMap((spec) =>
					spec && typeof spec === "object" && "from" in spec
						? [(spec as { from: string }).from.split(".")[0]]
						: [],
				),
			),
		);
		providers.set(primitive, slots);
	}
	if (slots.has(slot)) {
		const around = slot === "root" ? {} : aroundOf(context, primitive);
		context[aroundKeyOf(primitive)] = {
			...around,
			[slot]: () => slotProps?.() ?? {},
		};
	}
}

export {
	type Around,
	aroundKeyOf,
	aroundOf,
	type Context,
	findHandle,
	provideInstance,
	useHandle,
	usePart,
};
