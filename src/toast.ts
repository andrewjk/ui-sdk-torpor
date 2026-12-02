import {
	createToaster as createCoreToaster,
	toast as coreToast,
	type Toaster,
} from "@ui-sdk/core/toast";
import type { ToastContent } from "./toast/context.ts";

/**
 * Shows a toast from anywhere: `toast("Saved")`, `toast.success(...)`,
 * `toast.promise(save(), { loading, success, error })`. Content is text or a snippet.
 * @stable
 */
const toast = coreToast as Toaster<ToastContent>;

/**
 * Creates a queue of toasts and the function that adds to it, for a second
 * region with its own toasts. Pass it to that region as `toaster`.
 * @stable
 */
const createToaster = createCoreToaster as <Content = ToastContent>(
	options?: Parameters<typeof createCoreToaster>[0],
) => Toaster<Content>;

// Core's `Toast` and `ToastAction` types end in `Data` here, since the components have their names.
export type {
	Toast as ToastData,
	ToastAction as ToastActionData,
	ToastActionDetails,
	ToastActionProps,
	ToastButtonState,
	ToastCancel,
	ToastCloseProps,
	ToastDismissDetails,
	ToastDismissReason,
	Toaster,
	ToastItem,
	ToastOptions,
	ToastPauseReason,
	ToastRegionOptions,
	ToastRegionPrimitive,
	ToastRegionState,
	ToastState,
	ToastType,
} from "@ui-sdk/core/toast";

export { createToaster, toast };
export { default as ToastRegion } from "./toast/ToastRegion.torp";
export { default as Toast } from "./toast/Toast.torp";
export { default as ToastTitle } from "./toast/ToastTitle.torp";
export { default as ToastDescription } from "./toast/ToastDescription.torp";
export { default as ToastAction } from "./toast/ToastAction.torp";
export { default as ToastClose } from "./toast/ToastClose.torp";
export type { ToastContent, ToastRegionProps } from "./toast/context.ts";
