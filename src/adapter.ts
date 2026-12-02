/**
 * The Torpor renderer for `@ui-sdk/core`: what `@ui-sdk/svelte`'s
 * `use-primitive.svelte.ts` and `instance.ts` do, written for Torpor's
 * reactivity (`$watch`, `$run`, `$peek`) and `$context`.
 *
 * `<Part>` spreads a part's merged attributes on the server, so they're in
 * the server's HTML. On the client it hands the element to `attach`, which
 * binds it to the core and writes them with the core's own `applyAttrs`,
 * again whenever the part's attributes or the user's props change: a spread
 * there would replace the whole `style`, which the core's own channels write
 * too.
 */
import type {
	Attrs,
	OptionsOf,
	Primitive,
	PropsOf,
	SlotName,
	StateOf,
	TypesOf,
} from "@ui-sdk/core";
import {
	applyAttrs,
	attrs as partAttrs,
	createListSnapshots,
	handlers as partHandlers,
	noteEarlyText,
	partState,
	present as isPresent,
	ref as partRef,
	schemaOf,
	selectedKeys,
	subscribe,
	takeOwnId,
	yieldToAuthor,
} from "@ui-sdk/core/renderer";
import * as view from "@torpor/view";
import { $cache, $peek, $run, $unwrap, $watch } from "@torpor/view";

/** A component's `$context`, which `provideInstance` and `usePart` read and write. */
type Context = Record<PropertyKey, any>;

/**
 * What `usePrimitive` returns, and what a root puts in context for its parts.
 */
type PrimitiveHandle<P extends Primitive> = {
	/** The core instance `usePrimitive` made, with its `get()`, `part()` and `api`. */
	instance: ReturnType<P>;
	/** The methods its definition declares, like Tabs' `setValue`. */
	readonly api: TypesOf<P>["api"];
	/** The instance's state now. Reading it tracks nothing. */
	readonly state: TypesOf<P>["state"];
};

/**
 * One part of a component: its presence, attributes and state, and how
 * `<Part>` binds its element.
 */
type PartBinding<State = unknown> = {
	/** Whether the part's element should exist. Reading it tracks it. */
	readonly present: boolean;
	/** The part's own attributes, like its `id` for another part to point at. Reading it tracks them. */
	readonly attrs: Attrs;
	/** The part's state. Reading it tracks it. */
	readonly state: State;
	/**
	 * The part's attributes merged with the user's props, for `<Part>` to
	 * spread on the server. On the client it's `undefined`, since `attach`
	 * writes them.
	 */
	serverAttrs: (
		user: Record<string, unknown> | undefined,
		omit?: readonly string[],
	) => Attrs | undefined;
	/**
	 * Binds an element to the part: the core's ref and listeners, with the
	 * user's props merged in, written now and whenever they change. Returns the
	 * cleanup. `<Part>` calls it from its element's `onmount`.
	 */
	attach: (
		el: HTMLElement,
		user: () => Record<string, unknown> | undefined,
		omit?: readonly string[],
	) => () => void;
};

const emptyObject: Record<string, unknown> = Object.freeze({});
const emptyProps = () => emptyObject;
const noop = () => {};
// Whether this is Torpor's server runtime, which the server build resolves
// `@torpor/view` to. HACK: Torpor has no flag for it, so this looks for an
// export only the server runtime has.
const onServer = "t_render_context" in view;
// The framework attaches every listener, so the user's can run first and
// `preventDefault()` the built-in behavior, as in the Svelte renderer.
const refOptions = { by: "framework", attaches: "all" } as const;

// A cached derivation, like Svelte's `$derived.by`: a `$cache` in a watched
// getter runs `compute` again only once something it read changed.
const memo = <Value>(compute: () => Value) => {
	const cached = $watch({
		get value() {
			return $cache(compute);
		},
	});
	return (): Value => cached.value;
};

// The primitive each instance was made from, for a part given only its handle.
const primitives = new WeakMap<object, Primitive>();

// The context key a root provides its instance under, one per primitive.
const instanceKeys = new WeakMap<Primitive, symbol>();
// The context key the parts that others take props `from` provide them under.
const aroundKeys = new WeakMap<Primitive, symbol>();

function keyOf(keys: WeakMap<Primitive, symbol>, primitive: Primitive, label: string) {
	let key = keys.get(primitive);
	if (!key) {
		key = Symbol(`${primitive.name ?? "primitive"}-${label}`);
		keys.set(primitive, key);
	}
	return key;
}

/**
 * Creates the instance for a component's life. `options` is a getter, so the
 * props it reads stay in sync: when one changes, the instance gets the new
 * options. It carries the component's id as `id`, prefixed with `ui-sdk-`.
 */
function usePrimitive<P extends Primitive>(
	primitive: P,
	options: () => OptionsOf<P> & { id: string },
): PrimitiveHandle<P> {
	const snapshot = createListSnapshots(primitive, memo);
	const first = $peek(() => plain(snapshot(options()))) as Record<string, unknown>;
	const prefixed = `ui-sdk-${first.id as string}`;
	noteEarlyText();
	const instance = primitive({ ...first, id: prefixed } as OptionsOf<P>) as ReturnType<P>;
	primitives.set(instance, primitive);

	// Hands the options to the instance whenever a prop it reads changes. The
	// first run has the constructor's options.
	let firstRun = true;
	$run(() => {
		const next = { ...plain(snapshot(options())), id: prefixed } as OptionsOf<P>;
		if (firstRun) {
			firstRun = false;
			return;
		}
		$peek(() => instance.setOptions(next));
	});
	// Leaving the page settles a pending controller `open()` and detaches the controller.
	$run(() => () => instance.destroy());

	return {
		instance,
		get api() {
			return instance.api as TypesOf<P>["api"];
		},
		get state() {
			return instance.get() as TypesOf<P>["state"];
		},
	};
}

// Torpor's proxies unwrapped, so the core holds and compares plain values.
function plain(options: Record<string, unknown>): Record<string, unknown> {
	const result: Record<string, unknown> = {};
	for (const key in options) {
		result[key] = $unwrap(options[key] as Record<PropertyKey, any>);
	}
	return result;
}

/** Makes `handle` the nearest instance of `primitive` for the parts inside the component. */
function provideInstance<P extends Primitive>(
	context: Context,
	primitive: P,
	handle: PrimitiveHandle<P>,
): void {
	context[keyOf(instanceKeys, primitive, "instance")] = handle;
	// A root starts its parts with nothing around them, so a nested root's
	// parts never read an outer one's.
	context[keyOf(aroundKeys, primitive, "around")] = {};
}

/** The nearest instance of `primitive`, which a root provided. Throws outside one. */
function useHandle<P extends Primitive>(context: Context, primitive: P): PrimitiveHandle<P> {
	const handle = context[keyOf(instanceKeys, primitive, "instance")] as
		| PrimitiveHandle<P>
		| undefined;
	if (!handle) {
		throw new Error(`A ${primitive.name} part must be used inside its root.`);
	}
	return handle;
}

/** The nearest instance of `primitive`, which a root provided, or nothing outside one. */
function findHandle<P extends Primitive>(
	context: Context,
	primitive: P,
): PrimitiveHandle<P> | undefined {
	return context[keyOf(instanceKeys, primitive, "instance")] as PrimitiveHandle<P> | undefined;
}

/** The props of the parts around one, by slot, as getters. */
type Around = Record<string, () => Record<string, unknown>>;

// The slots whose props a nested part takes `from` them, by primitive.
const providerSlots = new WeakMap<Primitive, Set<string>>();

function providersOf(primitive: Primitive) {
	let slots = providerSlots.get(primitive);
	if (!slots) {
		const schema = schemaOf(primitive);
		slots = new Set(
			Object.values(schema.slots).flatMap((props) =>
				Object.values(props as Record<string, unknown>).flatMap((spec) =>
					spec && typeof spec === "object" && "from" in spec
						? [(spec as { from: string }).from.split(".")[0]]
						: [],
				),
			),
		);
		providerSlots.set(primitive, slots);
	}
	return slots;
}

/** The context key the parts others take props `from` provide them under. */
const aroundKeyOf = (primitive: Primitive): symbol => keyOf(aroundKeys, primitive, "around");

/** The props of the parts around this component, which nested parts read `from`. */
function aroundOf(context: Context, primitive: Primitive): Around {
	return (context[keyOf(aroundKeys, primitive, "around")] as Around | undefined) ?? {};
}

// A part others take props `from` provides its props to the parts inside it.
function provideProps(
	context: Context,
	primitive: Primitive,
	slot: string,
	slotProps: () => Record<string, unknown>,
) {
	if (providersOf(primitive).has(slot)) {
		const key = keyOf(aroundKeys, primitive, "around");
		context[key] = { ...aroundOf(context, primitive), [slot]: slotProps };
	}
}

/**
 * Renders one part written by hand: subscribes it to its instance. `owner`
 * is `usePrimitive`'s handle, or the primitive, whose nearest instance it
 * uses. `slotProps` is a getter of the slot's props.
 *
 * @example
 * const star = usePart($context, rating, "star", () => ({ value: $props.value }))
 */
function usePart<P extends Primitive, S extends SlotName<P>>(
	context: Context,
	owner: P | PrimitiveHandle<P>,
	slot: S,
	slotProps?: () => PropsOf<P, S>,
): PartBinding<StateOf<P, S>> {
	const handle = typeof owner === "function" ? useHandle(context, owner) : owner;
	const primitive = typeof owner === "function" ? owner : primitives.get(handle.instance);
	const props = (slotProps ?? emptyProps) as () => PropsOf<P, S>;
	if (primitive) {
		provideProps(context, primitive, slot, props as () => Record<string, unknown>);
	}
	return useHandlePart(handle, slot, props);
}

/**
 * Subscribes a part to its instance. A change the core reports, or a change
 * to the props `props` reads, renders the part again: its presence, its
 * state and, once bound, its element's attributes.
 */
function useHandlePart<P extends Primitive, S extends SlotName<P>>(
	handle: PrimitiveHandle<P>,
	name: S,
	props: () => PropsOf<P, S>,
): PartBinding<StateOf<P, S>> {
	const instance = handle.instance;
	const partOf = () => instance.part(name, props());

	// Bumped when the core reports a change. Written, never read, outside
	// the effects that render, so writing it subscribes nothing.
	let ticks = 0;
	const view = $watch({ tick: 0 });

	// Subscribes again only when the part, or the values it selects on, change.
	let subscribed: unknown;
	let selected: string | undefined;
	let unsubscribe = noop;
	$run(() => {
		const current = partOf();
		$peek(() => {
			const values = selectedKeys(current);
			if (current === subscribed && values === selected) {
				return;
			}
			subscribed = current;
			selected = values;
			unsubscribe();
			unsubscribe = subscribe(current, () => {
				view.tick = ++ticks;
			});
		});
	});
	$run(() => () => unsubscribe());

	// Reads the part as it is now, tracking the core's changes and the props.
	const current = () => {
		view.tick;
		const part = partOf();
		return part;
	};

	const binding: PartBinding<StateOf<P, S>> = {
		get present() {
			const part = current();
			return $peek(() => isPresent(part));
		},
		get attrs() {
			const part = current();
			return $peek(() => partAttrs(part));
		},
		get state() {
			const part = current();
			return $peek(() => partState(part)) as StateOf<P, S>;
		},
		serverAttrs(user, omit) {
			if (!onServer) {
				return undefined;
			}
			const part = $peek(partOf);
			return $peek(() => mergeAttrs(readUser(user, omit), partAttrs(part)));
		},
		attach(el, user, omit) {
			// The user's props from the last render, for the listeners.
			let latest: Record<string, unknown> = emptyObject;
			const part = $peek(partOf);
			const ref = partRef(part, refOptions);
			$peek(() => ref(el));

			// The core's listeners run after the user's, unless the user's
			// prevented the default. Pointer, touch and wheel listeners are the
			// same as the others here, since Torpor doesn't delegate these.
			const cleanups: (() => void)[] = [];
			const handlers = partHandlers(part) as Record<string, (event: Event) => void>;
			const handled = new Set<string>();
			for (const type in handlers) {
				handled.add(type);
				const handler = handlers[type];
				const listener = (event: Event) => {
					const own = latest[`on${type}`];
					if (typeof own === "function") {
						own.call(el, event);
					}
					if (!event.defaultPrevented) {
						handler(event);
					}
				};
				el.addEventListener(type, listener);
				cleanups.push(() => el.removeEventListener(type, listener));
			}

			// The user's listeners for types the core doesn't handle, added and
			// removed as the props change.
			const userListeners = new Map<string, EventListener>();
			const syncListeners = () => {
				const seen = new Set<string>();
				for (const key in latest) {
					const value = latest[key];
					if (!key.startsWith("on") || typeof value !== "function") {
						continue;
					}
					const type = key.slice(2).toLowerCase();
					if (handled.has(type)) {
						continue;
					}
					seen.add(type);
					if (!userListeners.has(type)) {
						const listener = (event: Event) => {
							const own = latest[key];
							if (typeof own === "function") {
								own.call(el, event);
							}
						};
						userListeners.set(type, listener);
						el.addEventListener(type, listener);
					}
				}
				for (const [type, listener] of userListeners) {
					if (!seen.has(type)) {
						el.removeEventListener(type, listener);
						userListeners.delete(type);
					}
				}
			};

			// Writes the merged attributes whenever the part's attributes or the
			// user's props change. The element's region owns the effect, so it
			// stops when the element goes.
			$run(() => {
				const part = current();
				latest = readUser(user(), omit);
				$peek(() => {
					if (latest.id != null) {
						takeOwnId(part, latest.id);
					}
					applyAttrs(el, mergeAttrs(latest, partAttrs(part)), "torpor");
					syncListeners();
				});
			});

			return () => {
				for (const cleanup of cleanups) {
					cleanup();
				}
				for (const [type, listener] of userListeners) {
					el.removeEventListener(type, listener);
				}
				$peek(() => ref(null));
			};
		},
	};
	return binding;
}

// The user's props without the ones the component took for itself, read so
// that a change to any of them is tracked.
function readUser(user: Record<string, unknown> | undefined, omit?: readonly string[]) {
	if (!user) {
		return emptyObject;
	}
	const result: Record<string, unknown> = {};
	for (const key of Object.keys(user)) {
		if (key !== "as" && !omit?.includes(key)) {
			result[key] = user[key];
		}
	}
	return result;
}

// Later styles win, so a part's own inline styles beat the user's.
function mergeStyles(user: string | undefined, own: string | undefined) {
	if (!own) {
		return user;
	}
	if (user) {
		return `${user.replace(/;\s*$/, "")};${own}`;
	}
	return own;
}

/**
 * The user's attributes merged with the part's own. The part's win, apart
 * from an `id` the user gives and what `yieldToAuthor` leaves to the user,
 * like an `aria-label`. Listeners are added by `attach`, not written.
 */
function mergeAttrs(user: Record<string, unknown>, own: Attrs): Attrs {
	const result: Attrs = {};
	for (const key in user) {
		const value = user[key];
		if (typeof value === "function") {
			continue;
		}
		const text = attributeText(key, value);
		if (text !== undefined) {
			result[key] = text;
		}
	}
	const yielded = yieldToAuthor(own, (key) => user[key] != null);
	for (const key in yielded) {
		const value = yielded[key];
		if (value !== undefined && !(key === "id" && user.id != null)) {
			result[key] = value;
		}
	}
	if ("style" in own) {
		result.style = mergeStyles(result.style ?? undefined, own.style ?? undefined);
	}
	return result;
}

// An attribute's text, as Torpor writes it: `false`, `null` and `undefined`
// remove it, `true` writes `""`, and a class may be a list or an object.
function attributeText(name: string, value: unknown): string | undefined {
	if (value == null || value === false) {
		return undefined;
	}
	if (value === true) {
		return "";
	}
	if (name === "class" && typeof value === "object") {
		return classText(value);
	}
	if (name === "style" && typeof value === "object") {
		return Object.entries(value as Record<string, unknown>)
			.filter(([, v]) => v != null && v !== false)
			.map(
				([k, v]) =>
					`${k.startsWith("--") ? k : k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${String(v)}`,
			)
			.join("; ");
	}
	return String(value);
}

function classText(value: unknown): string {
	if (Array.isArray(value)) {
		return value.map(classText).filter(Boolean).join(" ");
	}
	if (value && typeof value === "object") {
		return Object.keys(value)
			.filter((key) => (value as Record<string, unknown>)[key])
			.join(" ");
	}
	return value ? String(value) : "";
}

/**
 * A part with no instance behind it: the user's props, and a fixed state.
 */
function plainPart<State>(state: State): PartBinding<State> {
	return {
		present: true,
		attrs: {},
		state,
		serverAttrs: (user, omit) => (onServer ? mergeAttrs(readUser(user, omit), {}) : undefined),
		attach(el, user, omit) {
			// The element's region owns the effect, so it stops when the element goes.
			$run(() => {
				const latest = readUser(user(), omit);
				$peek(() => applyAttrs(el, mergeAttrs(latest, {}), "torpor"));
			});
			return noop;
		},
	};
}

/**
 * The name of a bindable option's change callback: `onValueChange` for `value`.
 */
const changeOf = (key: string): string => `on${key[0].toUpperCase()}${key.slice(1)}Change`;

export {
	aroundKeyOf,
	aroundOf,
	changeOf,
	findHandle,
	type Around,
	type Context,
	type PartBinding,
	plainPart,
	primitives,
	type PrimitiveHandle,
	provideInstance,
	useHandle,
	useHandlePart,
	usePart,
	usePrimitive,
};
