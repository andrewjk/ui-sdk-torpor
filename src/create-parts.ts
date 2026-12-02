import type { OptionsOf, Primitive, PropsOf, SlotName } from "@ui-sdk/core";
import { schemaOf } from "@ui-sdk/core/renderer";
import type { Component } from "@torpor/view";
import SchemaPart from "./create-parts/SchemaPart.torp";
import type { PartConfig } from "./create-parts/schema.ts";

// "tab-icon" is "TabIcon".
const pascal = (name: string) =>
	name.replace(/(^|-)(\w)/g, (_, _dash, char: string) => char.toUpperCase());

// "tab-icon" is `TabIcon`.
type Pascal<Name extends string> = Name extends `${infer Head}-${infer Tail}`
	? `${Capitalize<Head>}${Pascal<Tail>}`
	: Capitalize<Name>;

/**
 * The props a part takes: its slot's props, and any attributes, which go on
 * its element.
 */
type PartProps<P extends Primitive, S extends string> = (S extends SlotName<P>
	? PropsOf<P, S>
	: {}) &
	Record<string, unknown>;

/**
 * The components `createParts` makes: `Root`, and one per tagged slot, named
 * in Pascal case. `Root` also takes the primitive's options.
 */
type Parts<P extends Primitive, Tags extends { [S in SlotName<P>]?: string }> = {
	Root: Component<Partial<OptionsOf<P>> & PartProps<P, "root">>;
} & {
	[S in Exclude<keyof Tags, "root"> & string as Pascal<S>]: Component<PartProps<P, S>>;
};

/**
 * Every part of a primitive as a component. `Root` makes the instance from
 * the primitive's options and shares it with the parts inside it. Each slot
 * named in `tags` becomes a component that renders that tag, named in Pascal
 * case, like `TabIcon` for `tab-icon`. Without a `root` tag, `Root` renders
 * only its content. Every part takes a `render` fill and content, which
 * receives its state. An option with an `on<Key>Change` callback can be
 * bound, like `&value`.
 *
 * @example
 * const { Root: Playlist, Track: PlaylistTrack } = createParts(playlist, { root: "ul", track: "li" })
 */
function createParts<P extends Primitive, const Tags extends { [S in SlotName<P>]?: string }>(
	primitive: P,
	tags: Tags,
): Parts<P, Tags> {
	const schema = schemaOf(primitive);
	// The slots whose props a nested part takes, which provide them to it.
	const providers = Object.values(schema.slots).flatMap((props) =>
		Object.values(props as Record<string, unknown>).map(
			(spec) =>
				spec &&
				typeof spec === "object" &&
				"from" in spec &&
				(spec as { from: string }).from.split(".")[0],
		),
	);
	const parts: Record<string, Component> = {};
	for (const slot of new Set(["root", ...Object.keys(tags)])) {
		const tag = (tags as Record<string, string | undefined>)[slot];
		const config: PartConfig = {
			primitive,
			schema,
			slot,
			tag,
			provides: providers.includes(slot),
		};
		// A Torpor component takes its props, context and slots, and on the
		// client where it renders. This one hands them on to the generic part,
		// with the props untouched, so a binding still writes back to them.
		parts[pascal(slot)] = ((props: Record<string, any> | undefined, ...rest: any[]) =>
			(SchemaPart as any)({ config, props: props ?? {} }, ...rest)) as Component;
	}
	return parts as Parts<P, Tags>;
}

export { createParts, type Parts };
