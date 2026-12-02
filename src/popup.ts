import { portalTarget } from "@ui-sdk/core/renderer";
import type { Context } from "./instance.ts";
import type { PopupContainer, Portal } from "./use-primitive.ts";

// The container the nearest popup above renders into. Popups inside it render
// there too, like a menu inside a portaled popover, unless they name their own.
const InheritedContainer = Symbol("popup-container");

/** A getter for a popup's container: its own, else the one the popup around it renders into. */
function usePopupContainer(context: Context, own: () => PopupContainer): () => PopupContainer {
	const inherited = context[InheritedContainer] as (() => PopupContainer) | undefined;
	return () => own() ?? inherited?.();
}

/** Hands the container a popup renders into to the popups inside it. Call in the content's script. */
function providePopupContainer(context: Context, container: () => PopupContainer): void {
	context[InheritedContainer] = container;
}

/**
 * A popup's `portal` for `usePart`: its element moves into the container
 * `container` names, and stays in place without one or with `false`, like
 * content inside a viewport that moved. A comment holds its place, and the
 * element goes back before the part stops being present, so the region it
 * belongs to finds it there.
 */
function portalTo(container: () => PopupContainer | false): Portal {
	return (el) => {
		const current = container();
		const target = current === false ? null : portalTarget(current);
		if (!target || el.parentNode === target) {
			return;
		}
		const home = el.ownerDocument.createComment("");
		el.before(home);
		target.append(el);
		return () => {
			if (home.isConnected) {
				home.before(el);
			} else {
				el.remove();
			}
			home.remove();
		};
	};
}

export { useControllerEntry, useControllerTarget } from "./controller-target.ts";

export { type PopupContainer, portalTo, providePopupContainer, usePopupContainer };
