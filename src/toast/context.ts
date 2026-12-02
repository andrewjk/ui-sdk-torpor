import type { Toast as ToastData, toastRegion, ToastRegionOptions } from "@ui-sdk/core/toast";
import type { PopupContainer } from "../popup.ts";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";
import type { Component } from "@torpor/view";

/**
 * What toasts can say in Torpor: text, or a component to render.
 * @stable
 */
type ToastContent = string | Component;

type RegionHandle = PrimitiveHandle<typeof toastRegion>;

/**
 * Props for `ToastRegion`: the section's attributes, the region's options,
 * and where it renders. Its default slot renders each toast, usually with
 * `Toast` and its parts, and receives `$slot.toast` and `$slot.item`.
 * Without it, each toast renders its title, description, action and cancel
 * button. A `render` fill renders your own element, with `$slot.props` and
 * `$slot.attach`.
 * @stable
 */
type ToastRegionProps = Record<string, unknown> &
	ToastRegionOptions & {
		/** Where the region renders. Without top layer support, the body. */
		container?: PopupContainer;
	};

// The region and the toast a part belongs to.
type ToastContext = {
	region: RegionHandle;
	toast: () => ToastData<ToastContent>;
};

const ToastKey = Symbol("toast");

function useToast($context: Context, part: string) {
	const context = $context[ToastKey] as ToastContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <Toast>, in a <ToastRegion>.`);
	}
	return context;
}

export {
	type RegionHandle,
	type ToastContent,
	type ToastContext,
	ToastKey,
	type ToastRegionProps,
	useToast,
};
