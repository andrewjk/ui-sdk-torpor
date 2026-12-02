/**
 * The Torpor renderer for `@ui-sdk/core`, translated from `@ui-sdk/svelte`'s
 * `use-primitive.svelte.ts`: `$state` is a `$watch` object, `$derived` a
 * cached getter, `$effect.pre` a `$run` and `untrack` `$peek`.
 *
 * A part's attributes are spread on its element by `<Part>`, merged with the
 * user's props, on the server and the client. The element binds to the core
 * in its `onmount`, which `slot()` can't carry, since a Torpor spread can't
 * hold a mount hook: `<Part>` passes it as `attach`.
 */
import type {
	Attrs,
	OptionsOf,
	Part as CorePart,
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
	directNames,
	followed,
	handlers as partHandlers,
	noteEarlyText,
	partState,
	present as isPresent,
	ref as partRef,
	renderVersion,
	sameSlotState,
	schemaOf,
	selectedKeys,
	subscribe,
	takeOwnId,
	touched,
	yieldToAuthor,
} from "@ui-sdk/core/renderer";
import { trackBindable } from "./bindable.ts";
import { $cache, $peek, $run, $unwrap, $watch } from "@torpor/view";

/**
 * What `usePrimitive` returns, and what a component puts in context for its parts.
 */
type PrimitiveHandle<P extends Primitive> = {
	/** The core instance `usePrimitive` made, with its `get()`, `part()` and `api`. */
	instance: ReturnType<P>;
	/** The methods its definition declares, like Tabs' `setValue`. */
	api: TypesOf<P>["api"];
	/** The instance's state now. Reading it tracks nothing; parts read theirs through `usePart`. */
	readonly state: TypesOf<P>["state"];
	/**
	 * Whether the parent controls a key with a default, like `value`: it was
	 * defined from the start, the parent set it since, or the parent refused a
	 * change to it. Reading it tracks it.
	 */
	controls: (key: string) => boolean;
};

// Each instance's reads of what its props deliver, from `usePrimitive`: the
// names a part reads them by (`followed`), as one string that changes only
// when one of them does.
const deliveries = new WeakMap<object, (partOf: () => CorePart) => string>();

// Per instance with `onOpenChangeComplete`: its popup elements that stopped
// being present since the last call, each settling once Torpor removed it.
const exits = new WeakMap<object, Promise<void>[]>();
// Reads from an element's cleanup get the options delivered last.
let tearingDown = 0;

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

const emptyObject: Record<string, unknown> = Object.freeze({});
const emptyProps = () => emptyObject;
const refOptions = { by: "framework", attaches: "all" } as const;
const noop = () => {};

const handledCache = new WeakMap<object, Set<string> | null>();

function handledOf(part: CorePart) {
	const handlers = partHandlers(part);
	let cached = handledCache.get(handlers);
	if (cached !== undefined) {
		return cached;
	}
	let set: Set<string> | null = null;
	for (const type in handlers) {
		(set ??= new Set()).add(`on${type}`);
	}
	handledCache.set(handlers, set);
	return set;
}

function sameInitialOptions(a: Record<string, unknown>, b: Record<string, unknown>) {
	let aCount = 0;
	for (const key in a) {
		aCount++;
		if (!(key in b)) {
			return false;
		}
		const left = a[key];
		const right = b[key];
		if (typeof left === "function" && typeof right === "function") {
			continue;
		}
		if (!Object.is(left, right)) {
			return false;
		}
	}
	let bCount = 0;
	for (const _ in b) {
		bCount++;
	}
	return aCount === bCount;
}

// Torpor's proxies unwrapped, so the core holds and compares plain values.
function plain<T extends Record<string, unknown>>(options: T): T {
	const result: Record<string, unknown> = {};
	for (const key in options) {
		result[key] = $unwrap(options[key] as Record<PropertyKey, any>);
	}
	return result as T;
}

// The primitive each instance was made from, for a part given only its handle.
const primitives = new WeakMap<object, Primitive>();

/**
 * Creates the instance for a component's life. `options` is a getter, so
 * the props it reads stay in sync, and carries the component's `$id()` as
 * `id`, prefixed so a page using ui-sdk is recognizable from its HTML. Part
 * ids stay unprefixed, since some are keys, like saved resizable layouts.
 */
function usePrimitive<P extends Primitive>(
	primitive: P,
	options: () => OptionsOf<P> & { id: string },
): PrimitiveHandle<P> {
	const snapshot = createListSnapshots(primitive, memo);
	// The first options go into the constructor, since effects run after it.
	const first = $peek(() => plain(snapshot(options()))) as Record<string, unknown>;
	const prefixed = `ui-sdk-${first.id as string}`;
	const bindable = trackBindable(primitive, first, options);
	const hasComplete = "onOpenChangeComplete" in schemaOf(primitive).options;
	const removals: Promise<void>[] | undefined = hasComplete ? [] : undefined;
	const resolve = (next: Record<string, unknown>) => {
		const resolved = bindable.resolve(next);
		const complete = next.onOpenChangeComplete;
		if (removals && typeof complete === "function") {
			const target = resolved === next ? { ...next } : resolved;
			target.onOpenChangeComplete = (open: boolean) => {
				const pending = removals.splice(0);
				if (open || !pending.length) {
					return complete(open);
				}
				void Promise.all(pending).then(() => complete(open));
			};
			return target;
		}
		return resolved;
	};
	const firstResolved = { ...resolve(first), id: prefixed };
	noteEarlyText();
	const instance = primitive(firstResolved as OptionsOf<P>) as ReturnType<P>;
	primitives.set(instance, primitive);
	if (removals) {
		exits.set(instance, removals);
	}
	// Leaving the page settles a pending controller `open()` and detaches the controller.
	$run(() => () => instance.destroy());
	// The options as the instance takes them, made again when a prop changes.
	// A key the parent doesn't control stays unread (`controlledOnly`).
	const current = memo(() =>
		plain(
			snapshot({
				...bindable.controlledOnly(options()),
				id: prefixed,
			} as OptionsOf<P> & { id: string }) as Record<string, unknown>,
		),
	);
	// The instance's state reads what the props deliver, like a controlled
	// `value`, from here. Untracked, or every part would hear every prop.
	let seen: Record<string, unknown> | undefined;
	const delivered = instance.follow(() => (tearingDown && seen ? seen : (seen = $peek(current))));
	// What the props changed in it, counted by the names parts read it by
	// (`followed`). Each part compares its own counts, so a value moving
	// between two of 500 items updates two. The derived itself is how many
	// names changed, so props that change nothing parts read reach none.
	const counts: Record<string, number> = {};
	let changes = 0;
	let before: Record<string, unknown> | undefined;
	const marks = memo(() => {
		const next = current();
		if (before === undefined) {
			before = next;
			return 0;
		}
		$peek(() =>
			touched(delivered(undefined, before), delivered(), (name) => {
				counts[name] = (counts[name] ?? 0) + 1;
				changes++;
			}),
		);
		before = next;
		return changes;
	});
	deliveries.set(instance, (partOf) => {
		marks();
		const part = partOf();
		const names = followed(part, $peek(delivered), part.props);
		if (names.length === 1) {
			return String(counts[names[0]] ?? 0);
		}
		return names.map((name) => counts[name] ?? 0).join();
	});
	// Hands the options to the instance. What they change is counted first,
	// against the state before them, so parts hear a key derived from that
	// state too, like a drawer's snap point.
	let firstEffect = true;
	$run(() => {
		marks();
		const snapped = plain(snapshot(options()) as Record<string, unknown>);
		const next = { ...resolve(snapped), id: prefixed } as OptionsOf<P> & { id: string };
		$peek(() => {
			// The first run has the constructor's options. Previewing them reads
			// what they hold, so an object changed in place is heard, and finds
			// what the instance derives from them, like a group's value put in order.
			if (firstEffect) {
				firstEffect = false;
				if (sameInitialOptions(first, snapped) && !instance.preview(next)) {
					return;
				}
			}
			instance.setOptions(next);
		});
	});
	return opaque({
		instance,
		// Read when used, since reading it wakes an asleep instance.
		get api() {
			return instance.api as TypesOf<P>["api"];
		},
		controls: bindable.controls,
		get state() {
			return instance.get() as TypesOf<P>["state"];
		},
	});
}

/** A class, so Torpor's `$watch` doesn't wrap what has its prototype. */
class Opaque {}

/**
 * Keeps `object` as it is when it passes through props or reactive state:
 * Torpor deep-watches plain objects, and the core's instances hold internal
 * state that a proxy would hide.
 */
function opaque<T extends object>(object: T): T {
	return Object.setPrototypeOf(object, Opaque.prototype) as T;
}

/**
 * Where a popup renders: an element or fragment, or nothing to render in place.
 */
type PopupContainer = Element | DocumentFragment | null | undefined;

/**
 * Moves a part's element where it renders, for `usePart`'s `portal`, and
 * returns how to put it back, if it moved. Make one with `portalTo`.
 */
type Portal = (el: HTMLElement) => (() => void) | void;

/** What `slot()` returns: the attributes to spread on the part's element. */
type SlotAttributes = Record<string, unknown>;

/**
 * One part of a component: its presence, attributes, state, and how its
 * element is bound.
 */
type Part<P extends Primitive, S extends SlotName<P>> = PartBinding<StateOf<P, S>> & {
	/** Whether the part's element should exist. Reading it in a template tracks it. */
	readonly present: boolean;
	/** The part's attributes alone, like its `id` for another part to point at. Reading it tracks them. */
	readonly attrs: Attrs;
};

// Attributes in `skip` may differ.
function sameAttrs(a: Attrs, b: Attrs, skip?: readonly string[]) {
	let aCount = 0;
	for (const key in a) {
		aCount++;
		if ((a[key] !== b[key] || !(key in b)) && !skip?.includes(key)) {
			return false;
		}
	}
	let bCount = 0;
	for (const _ in b) {
		bCount++;
	}
	return aCount === bCount;
}

// Later styles win, so a part's own inline styles beat the user's.
function mergeStyles(user: unknown, own: string | undefined) {
	if (!own) {
		return user;
	}
	if (typeof user === "string" && user) {
		return `${user.replace(/;\s*$/, "")};${own}`;
	}
	return own;
}

/**
 * Subscribes a part to its instance: it updates its attributes only when
 * they or its presence change, and its state only for the keys content
 * read, so toggling one option updates that option, not all, and a
 * highlight change reaches only content that reads `highlighted`. `props`
 * is a getter: a part that takes another key, or new values to select on,
 * subscribes again. `owner` may be a getter too: a trigger given another
 * controller subscribes to that instance and binds the same element again,
 * so it keeps its focus. `portal`, from `portalTo`, moves a popup into its container.
 */
function useHandlePart<P extends Primitive, S extends SlotName<P>>(
	owner: PrimitiveHandle<P> | (() => PrimitiveHandle<P>),
	name: S,
	props: () => PropsOf<P, S> = emptyProps as () => PropsOf<P, S>,
	portal?: Portal,
): Part<P, S> {
	const isDynamicOwner = typeof owner === "function";
	// Read where it's used, so a getter's change reaches the effect and deriveds that read it.
	const instanceOf = isDynamicOwner
		? () => (owner as () => PrimitiveHandle<P>)().instance
		: () => (owner as PrimitiveHandle<P>).instance;
	// The instance the part is subscribed to, which its listener and element binding use.
	let instance = isDynamicOwner ? $peek(instanceOf) : (owner as PrimitiveHandle<P>).instance;
	// Bumped when the attributes or presence changed, when a read state key
	// did, and when the element must bind again.
	const ticks = $watch({ tick: 0, present: 0, state: 0, absent: 0, attach: 0 });
	let readAbsent = false;
	// What the last render showed, which the listener compares against.
	let shown: { attrs: Attrs | undefined; present: boolean } | undefined;
	let version = renderVersion(instance);
	// The state keys content read, and the snapshot it read them from.
	let read: Set<string> | undefined;
	let snapshot: Record<string, unknown> | undefined;
	// The user's props from the last `slot()` call, for its listeners.
	let user: Record<string, unknown> = emptyObject;
	let handled: Set<string> | null | undefined;

	// The core notifies from anywhere, a part's own `bind` included. Nothing
	// read here may become a dependency of the effect that's running.
	const check = (liveOnly: boolean, delivered: boolean) =>
		$peek(() => {
			// Parts read what the props deliver themselves (`delivery` below).
			if (delivered) {
				return;
			}
			const current = instance.part(name, props());
			if (read && read.size && snapshot) {
				const next = partState(current) as Record<string, unknown>;
				for (const key of read) {
					if (sameSlotState(next[key], snapshot[key])) {
						continue;
					}
					snapshot = next;
					// The render this causes reads its keys again.
					read.clear();
					ticks.state++;
					break;
				}
			}
			if (!shown) {
				return;
			}
			// Presence may read live state, so it is checked on every change.
			const present = isPresent(current);
			// Read before a popup moves below, which can render the part and so
			// replace `shown`.
			const wasPresent = shown.present;
			// Back in its region before Torpor removes it. The core can notify
			// again before Torpor renders, so each removal is waited for once.
			if (!present && wasPresent) {
				restore();
				restored = bound;
				if (portal && bound && !removed) {
					exits.get(instance)?.push(new Promise<void>((resolve) => (removed = resolve)));
				}
			}
			// Present again before Torpor removed it, like a navigation menu's
			// content as its viewport binds again: it goes back where it renders.
			if (present && restored && restored === bound) {
				back = portal?.(restored);
			}
			if (present) {
				restored = undefined;
			}
			// Present again before Torpor removed it: reopened, that close never
			// completes; still closed, like a select's list kept in the page
			// hidden, the close is done.
			if (present && removed) {
				if (!(instance.get() as { open?: boolean }).open) {
					removed();
				}
				removed = undefined;
			}
			if (present !== wasPresent) {
				ticks.present++;
				ticks.tick++;
				return;
			}
			// Live state changes no attributes, so there's nothing to compare. Core
			// writes a slot's `direct` attributes to the element itself.
			if (liveOnly) {
				return;
			}
			const latest = renderVersion(instance);
			if (latest === version) {
				return;
			}
			version = latest;
			if (!shown.attrs) {
				if (readAbsent) {
					ticks.absent++;
				}
				return;
			}
			if (!sameAttrs(partAttrs(current), shown.attrs, directNames(current))) {
				ticks.tick++;
			}
		});

	// How to put a popup that moved into its container back in its region,
	// before Torpor removes it, once.
	let back: (() => void) | void;
	const restore = () => {
		back?.();
		back = undefined;
	};
	// Torpor unbinds a part's element as it removes it.
	let removed: (() => void) | undefined;
	// The element put back in its region while the part wasn't present.
	let restored: HTMLElement | undefined;
	// The element the part is bound to, for `slot()` to write styles on.
	let bound: HTMLElement | undefined;
	// The merged style string the last `slot()` call produced.
	let styleShown: unknown;

	// Binds the element: moves a popup into its container first, so the core
	// binds it where it lives, then the core's ref and the merged listeners.
	// Returns the cleanup.
	const bindElement = (el: HTMLElement) => {
		// Tracked, so a new container moves the element and binds it again.
		back = portal?.(el);
		const current = $peek(() => instance.part(name, props()));
		const ref = partRef(current, refOptions);
		// A slot's `bind` runs in here, and what it reads, like app state behind
		// a function option, would bind the element again each time it changes.
		$peek(() => ref(el));
		bound = el;
		// The declarations the spread wrote are recorded, so a later change can drop them.
		if (typeof styleShown === "string") {
			applyAttrs(el, { style: styleShown }, "torpor-style");
		}
		// The core's listeners run after the user's, unless the user's
		// prevented the default.
		const handlers = partHandlers(current) as Record<string, (event: Event) => void>;
		const cleanups: (() => void)[] = [];
		for (const type in handlers) {
			const handler = handlers[type];
			const userKey = `on${type}`;
			const listener = (event: Event) => {
				const own = user[userKey];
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
		return () => {
			for (const cleanup of cleanups) {
				cleanup();
			}
			bound = undefined;
			tearingDown++;
			try {
				$peek(() => ref(null));
			} finally {
				tearingDown--;
			}
			restore();
			removed?.();
			removed = undefined;
		};
	};

	// Torpor writes a changed `style` string whole, which would drop the
	// declarations the core wrote on the element from `bind`, like a resizable
	// panel's size. Once the element is bound, the merged style is written
	// property by property, and what the element shows is what the spread
	// gets, so its write changes nothing.
	const styleFor = (merged: unknown) => {
		styleShown = merged;
		if (!bound) {
			return merged;
		}
		// A style that goes away takes what it wrote with it.
		if (typeof merged !== "string") {
			applyAttrs(bound, { style: undefined }, "torpor-style");
			return merged;
		}
		applyAttrs(bound, { style: merged }, "torpor-style");
		return bound.style.cssText;
	};

	let subscribed: ReturnType<typeof instance.part> | undefined;
	let selected: string | undefined;
	let unsubscribe = noop;
	// Subscribes before the first render. Runs again when the props change,
	// and subscribes again only when the part, or the values it selects on, do.
	$run(() => {
		const owned = instanceOf();
		const current = owned.part(name, props());
		$peek(() => {
			const values = selectedKeys(current);
			if (current === subscribed && values === selected) {
				return;
			}
			const rebind = subscribed !== undefined;
			instance = owned;
			subscribed = current;
			selected = values;
			unsubscribe();
			unsubscribe = subscribe(current, check);
			if (rebind) {
				ticks.attach++;
			}
		});
	});
	$run(() => () => unsubscribe());

	// What the part reads of the props' delivery: changes when one of its own names does.
	const delivery = memo(() => {
		const owned = instanceOf();
		return deliveries.get(owned)?.(() => owned.part(name, props()));
	});
	// Read without tracking: state reads the props, which every part would otherwise hear.
	const rendered = memo(() => {
		ticks.tick;
		delivery();
		const owned = instanceOf();
		const current = owned.part(name, props());
		return $peek(() => {
			const present = isPresent(current);
			const attrs = present ? partAttrs(current) : undefined;
			version = renderVersion(owned);
			shown = { attrs, present };
			return { attrs, present, part: current };
		});
	});
	const currentAttrs = () => {
		const attrs = rendered().attrs;
		if (attrs) {
			return attrs;
		}
		readAbsent = true;
		ticks.absent;
		return $peek(() => partAttrs(instanceOf().part(name, props())));
	};
	// Derived so readers like `portalTo` gate on the boolean and don't re-run
	// when a delivered prop changes without flipping presence.
	const present = memo(() => {
		ticks.present;
		delivery();
		const current = instanceOf().part(name, props());
		return $peek(() => {
			const next = isPresent(current);
			if (!shown) {
				shown = { attrs: undefined, present: next };
			} else {
				shown.present = next;
			}
			return next;
		});
	});
	let stateProxy: StateOf<P, S> | undefined;

	const part: Part<P, S> = {
		get present() {
			return present();
		},
		get attrs() {
			return currentAttrs();
		},
		get state() {
			return (stateProxy ??= new Proxy(opaque({}) as StateOf<P, S>, {
				get(_, property) {
					ticks.state;
					delivery();
					const current = instanceOf().part(name, props());
					snapshot = $peek(() => partState(current)) as Record<string, unknown>;
					if (typeof property === "string") {
						(read ??= new Set()).add(property);
					}
					return snapshot[property as string];
				},
			}));
		},
		slot(attributes = emptyObject) {
			user = attributes;
			const current = rendered();
			if (handled === undefined) {
				handled = handledOf(current.part);
			}
			if (attributes.id != null) {
				$peek(() => takeOwnId(current.part, attributes.id as string));
			}
			const result: SlotAttributes = {};
			// The core's listeners for a type run from the binding, after the
			// user's. Other listeners go on the element through the spread.
			for (const key in attributes) {
				const value = attributes[key];
				if (value !== undefined && (!handled || !handled.has(key))) {
					result[key] = value;
				}
			}
			// Attributes left undefined are absent, so they never replace a value
			// merged in, like a field's on its control. An `id` the user gives,
			// and what `yieldToAuthor` leaves to the user, stay the user's.
			const resolved = current.attrs ?? currentAttrs();
			const own = yieldToAuthor(resolved, (key) => attributes[key] != null);
			for (const key in own) {
				const value = own[key];
				if (value !== undefined && !(key === "id" && attributes.id != null)) {
					result[key] = value;
				}
			}
			if ("style" in resolved) {
				result.style = styleFor(mergeStyles(attributes.style, resolved.style ?? undefined));
			}
			return result;
		},
		attach(el) {
			// The element's region owns the effect, so it unbinds as the element
			// goes, and binds again when the part takes another key.
			$run(() => {
				ticks.attach;
				return bindElement(el);
			});
		},
	};
	return opaque(part);
}

/**
 * What `<Part>` renders from: the attributes `slot()` merges with the user's
 * props, how it binds the element, and the state its content receives. Every
 * `Part` is one.
 */
type PartBinding<State> = {
	slot: (user?: Record<string, unknown>) => SlotAttributes;
	/** Binds the element: `<Part>` calls it from the element's `onmount`. */
	attach: (el: HTMLElement) => void;
	readonly state: State;
};

/**
 * A part with no instance behind it, like a trigger outside its component
 * until the component mounts: the user's props over `defaults`, and a fixed
 * state. `attach` binds its element, if anything needs to.
 */
function plainPart<State>(
	state: State,
	defaults: Record<string, unknown> = {},
	attach: (el: HTMLElement) => void = noop,
): PartBinding<State> {
	return opaque({
		slot: (user: Record<string, unknown> = emptyObject) => ({ ...defaults, ...user }),
		attach,
		state,
	});
}

/** The part with its attributes passed through `wrap`, like a control's merged with its field's. */
/**
 * What another part adds to a part: attributes merged into its props, and a
 * binding for its element, like a field's for its control.
 */
type PartWrap = {
	/** Merges the other part's attributes into the part's props. */
	merge: (props: SlotAttributes) => SlotAttributes;
	/** Binds the part's element to the other part too. */
	attach: (el: HTMLElement) => void;
};

function wrapPart<State>(
	part: PartBinding<State>,
	wrapping: PartWrap | ((attributes: SlotAttributes) => SlotAttributes) | null | undefined,
	attach?: (el: HTMLElement) => void,
): PartBinding<State> {
	let wrap: ((attributes: SlotAttributes) => SlotAttributes) | undefined;
	if (typeof wrapping === "function") {
		wrap = wrapping;
	} else if (wrapping) {
		wrap = wrapping.merge;
		const own = attach;
		attach = own
			? (el) => {
					wrapping.attach(el);
					own(el);
				}
			: wrapping.attach;
	}
	if (!wrap && !attach) {
		return part;
	}
	return opaque({
		slot: (user?: Record<string, unknown>) => (wrap ? wrap(part.slot(user)) : part.slot(user)),
		attach: attach
			? (el) => {
					part.attach(el);
					attach(el);
				}
			: part.attach,
		get state() {
			return part.state;
		},
	});
}

/**
 * Props every part takes: its element's attributes. Content goes in the
 * default slot, which receives the part's state as `$slot.state`, and a
 * `render` fill renders your own element instead, with `$slot.props` to
 * spread on it and `$slot.attach` for its `onmount`.
 */
type PartProps<_State = {}, _Omit extends string = never> = Record<string, any>;

export {
	deliveries,
	exits,
	memo,
	type Part,
	type PartBinding,
	type PartProps,
	type PartWrap,
	plainPart,
	type PopupContainer,
	type Portal,
	primitives,
	type PrimitiveHandle,
	type SlotAttributes,
	useHandlePart,
	usePrimitive,
	wrapPart,
};
