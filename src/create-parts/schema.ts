// What `createParts`' generic part reads from a primitive's schema: a slot's
// props and the element's, ids made for `"id"` props left out, props a nested
// part takes `from` the part around it, and a root's bindable options.
import type { ChangeDetails, Primitive, PropSpec } from "@ui-sdk/core";
import type { schemaOf } from "@ui-sdk/core/renderer";
import { type Around, type Context, aroundOf, changeOf, useHandle } from "../adapter.ts";

type Schema = Record<string, PropSpec>;

type ListApi = { internal: { keyOf: (value: unknown) => string } };

/** What `createParts` binds a generic part to: its primitive and schema, its slot and its tag. */
type PartConfig = {
	primitive: Primitive;
	schema: NonNullable<ReturnType<typeof schemaOf>>;
	slot: string;
	tag?: string;
	/** Whether a nested part takes props from this one. */
	provides: boolean;
	/** The context key the parts around one are provided under. */
	aroundKey: symbol;
	/** The parts it renders after its element, like a switch's hidden input: tags by slot. */
	after?: Record<string, string>;
	/** The parts it renders inside its element, before its content, like a slider thumb's input. */
	inside?: Record<string, string>;
	/** The state key whose value is the part's content when it's given none, like a progress value's `text`. */
	text?: string;
	/** User props that go to the parts inside it, not its element, like a slider thumb's `aria-label`. */
	forward?: readonly string[];
	/** For a root, options that take the API of the nearest instance of another primitive, like a toggle's `group`. */
	link?: Record<string, Primitive>;
	/** Whether this part makes the instance, which a root does, or a group's `group` part. */
	owns: boolean;
};

// A spec is a kind, a kind with `from`, or a parser function for custom
// elements' attributes, which is never an id here.
const kindOf = (spec: PropSpec) => (typeof spec === "object" ? spec.kind : spec);

/** The names a part takes for itself, which aren't attributes. An `id` stays an attribute. */
function ownNames(...schemas: Schema[]): string[] {
	const names = new Set<string>();
	for (const schema of schemas) {
		for (const key in schema) {
			if (key !== "id") {
				names.add(key);
			}
		}
	}
	return [...names];
}

/**
 * A slot's props as a getter: those its schema names, with `"id"` props left
 * out made from `id`, and those it takes `from` another slot filled in from
 * the nearest part of that slot. A part others take from provides its props
 * to the parts inside it.
 */
function slotPropsOf(
	context: Context,
	{ primitive, schema: full, slot }: PartConfig,
	props: Record<string, unknown>,
	id: string,
): { props: () => Record<string, unknown>; schema: Schema } {
	const schema: Schema = (full.slots as Record<string, Schema>)[slot] ?? {};
	const around: Around = aroundOf(context, primitive);
	for (const spec of Object.values(schema)) {
		const from = typeof spec === "object" && spec.required && spec.from.split(".")[0];
		if (from && !around[from]) {
			throw new Error(`A ${primitive.name} ${slot} part must be used inside its ${from}.`);
		}
	}
	const keyOf = Object.values(schema).some((spec) => kindOf(spec) === "key")
		? (useHandle(context, primitive).api as unknown as ListApi).internal.keyOf
		: undefined;
	const own = () => {
		const result: Record<string, unknown> = {};
		for (const name in schema) {
			const spec = schema[name];
			let value = props[name];
			if (value === undefined && typeof spec === "object") {
				const [from, prop = name] = spec.from.split(".");
				value = around[from]?.()[prop];
			}
			if (value === undefined && kindOf(spec) === "id") {
				value = name === "id" ? id : `${id}-${name}`;
			}
			result[name] = value;
			if (keyOf && kindOf(spec) === "key") {
				result.id ??= keyOf(value);
			}
		}
		return result;
	};
	return { props: own, schema };
}

/**
 * A root's options as a getter, with `id`. An option with an `on<Key>Change`
 * callback can be bound with `&key`: the change is written back to the props,
 * which a binding hands to the parent. An unbound value changes locally until
 * the parent passes another, as in Svelte.
 */
function rootOptions(
	options: Schema,
	props: Record<string, any>,
	id: string,
	links: Record<string, (() => unknown) | undefined> = {},
): () => Record<string, unknown> & { id: string } {
	const bindable = Object.keys(options).filter((key) => options[changeOf(key)] === "callback");
	// One callback per bindable option for the root's life.
	const changes = bindable.map((key) => (next: unknown, details: ChangeDetails<string>) => {
		// The callback runs first, so canceling there also keeps a bound value as it was.
		props[changeOf(key)]?.(next, details);
		if (!details.canceled) {
			props[key] = next;
		}
	});
	return () => {
		const result: Record<string, unknown> & { id: string } = { id };
		for (const key in options) {
			result[key] = props[key];
		}
		bindable.forEach((key, index) => {
			result[changeOf(key)] = changes[index];
		});
		for (const key in links) {
			result[key] ??= links[key];
		}
		return result;
	};
}

export { ownNames, type PartConfig, rootOptions, slotPropsOf };
