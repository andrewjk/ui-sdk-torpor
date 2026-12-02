import type { Context } from "./instance.ts";
import { $watch } from "@torpor/view";

/**
 * Where an input renders while its popup presents as a sheet: in a header the
 * content renders at its top. The root calls `provideSheetHeader()`, the
 * content calls `useSheetHeader()` in the `onmount` of the header it renders
 * while the popup's `header` part is present, and the input's part takes
 * `portalTo(useInSheetHeader())` as its portal, so there's one input at a time.
 */
const SheetHeaderKey = Symbol("sheet-header");

type SheetHeader = {
	/** The header's element while it's in the page. Reading it tracks it. */
	readonly element: HTMLElement | null;
	/** Records the header's element while it's in the page. Returns the cleanup. */
	record: (el: HTMLElement) => () => void;
};

/** Call in the root's script. */
function provideSheetHeader(context: Context): void {
	const box = $watch({ element: null as HTMLElement | null }, { shallow: true });
	context[SheetHeaderKey] = {
		get element() {
			return box.element;
		},
		record: (el: HTMLElement) => {
			box.element = el;
			return () => {
				if (box.element === el) {
					box.element = null;
				}
			};
		},
	} satisfies SheetHeader;
}

/** Call in the content's script. The `onmount` for the header's element. */
function useSheetHeader(context: Context): (el: HTMLElement) => (() => void) | void {
	return (context[SheetHeaderKey] as SheetHeader | undefined)?.record ?? (() => {});
}

/**
 * Call in the input's script, for its part's `portal`: the sheet's header
 * while there is one, else `false` to stay in place. The part binds the
 * input again where it lands, which is when the core gives it focus back.
 */
function useInSheetHeader(context: Context): () => HTMLElement | false {
	const header = context[SheetHeaderKey] as SheetHeader | undefined;
	return () => header?.element ?? false;
}

export { provideSheetHeader, useInSheetHeader, useSheetHeader };
