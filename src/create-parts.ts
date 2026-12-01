import type { Primitive, SlotName } from "@ui-sdk/core";
import { schemaOf } from "@ui-sdk/core/renderer";
import type { Component } from "@torpor/view";
import { aroundKeyOf } from "./adapter.ts";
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
 * The components `createParts` makes: `Root`, and one per tagged slot, named
 * in Pascal case. Torpor types every component as `Component`, so their props
 * aren't checked.
 */
type Parts<P extends Primitive, Tags extends { [S in SlotName<P>]?: string }> = {
	Root: Component;
} & {
	[S in Exclude<keyof Tags, "root"> & string as Pascal<S>]: Component;
} & {
	/** A `root` part, when `rootSlot` names another slot for `Root`. */
	RootPart: Component;
};

/** How `createParts` renders parts beyond those named in `tags`. */
type CreatePartsOptions<P extends Primitive> = {
	/**
	 * The slot `Root` renders, when it isn't `root`, like a radio group's
	 * `group`, whose `root` is each radio.
	 */
	rootSlot?: SlotName<P>;
	/**
	 * Parts a part renders after its element, by its slot and theirs, like
	 * the hidden `<input>` a switch submits with its form:
	 * `{ root: { input: "input" } }`.
	 */
	after?: { [S in SlotName<P>]?: { [T in SlotName<P>]?: string } };
	/**
	 * Parts a part renders inside its element, before its content, like a
	 * slider thumb's range input: `{ thumb: { "thumb-input": "input" } }`.
	 */
	inside?: { [S in SlotName<P>]?: { [T in SlotName<P>]?: string } };
	/**
	 * The state key a part renders as its content when given none, by slot,
	 * like a progress value's `text`: `{ value: "text" }`.
	 */
	text?: { [S in SlotName<P>]?: string };
	/**
	 * User props a part hands to the parts `inside` it, not its own element,
	 * by slot, like the label a slider thumb's input takes:
	 * `{ thumb: ["aria-label"] }`.
	 */
	forward?: { [S in SlotName<P>]?: readonly string[] };
	/**
	 * Options of the root that take the API of the nearest instance of
	 * another primitive, like a toggle's `group`: `{ group: toggleGroup }`.
	 */
	link?: Record<string, Primitive>;
};

/**
 * Every part of a primitive as a component. `Root` makes the instance from
 * the primitive's options and shares it with the parts inside it. Each slot
 * named in `tags` becomes a component that renders that tag, named in Pascal
 * case, like `TabIcon` for `tab-icon`. Without a `root` tag, `Root` renders
 * only its content. `options.after` names parts `Root` renders after its
 * element, like a switch's hidden input. An option with an `on<Key>Change` callback can be bound,
 * like `&value`.
 *
 * @example
 * const { Root: Playlist, Track: PlaylistTrack } = createParts(playlist, { root: "ul", track: "li" })
 */
function createParts<P extends Primitive, const Tags extends { [S in SlotName<P>]?: string }>(
	primitive: P,
	tags: Tags,
	options: CreatePartsOptions<P> = {},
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
	const rootSlot: string = options.rootSlot ?? "root";
	const extras = options as {
		after?: Record<string, Record<string, string>>;
		inside?: Record<string, Record<string, string>>;
		text?: Record<string, string>;
		forward?: Record<string, readonly string[]>;
	};
	// `Root` makes the instance and renders the root slot. With another root
	// slot, like a radio group's `group`, a `root` tag is a part like the
	// others, named `RootPart`.
	const entries: [name: string, slot: string, owns: boolean][] = [["Root", rootSlot, true]];
	for (const key of Object.keys(tags)) {
		if (key !== rootSlot) {
			entries.push([key === "root" ? "RootPart" : pascal(key), key, false]);
		}
	}
	for (const [name, slot, owns] of entries) {
		const tag = (tags as Record<string, string | undefined>)[slot];
		const config: PartConfig = {
			primitive,
			schema,
			slot,
			tag,
			owns,
			provides: providers.includes(slot),
			aroundKey: aroundKeyOf(primitive),
			after: extras.after?.[slot],
			inside: extras.inside?.[slot],
			text: extras.text?.[slot],
			forward: extras.forward?.[slot],
			link: owns ? options.link : undefined,
		};
		// A Torpor component is a function of where it renders, its props, its
		// context and its slots. This one hands them on to the generic part,
		// with the props untouched, so a binding still writes back to them.
		// HACK: on the server a component takes (props, context, slots), so a
		// first argument that isn't a node is the props.
		parts[name] = ((...args: any[]) => {
			if (args[0] && typeof args[0] === "object" && "nodeType" in args[0]) {
				const [parent, anchor, props, context, slots] = args;
				return SchemaPart(parent, anchor, { config, props: props ?? {} }, context, slots);
			}
			const [props, context, slots] = args;
			return (SchemaPart as any)({ config, props: props ?? {} }, context, slots);
		}) as Component;
	}
	return parts as Parts<P, Tags>;
}

export { createParts, type CreatePartsOptions, type Parts };
