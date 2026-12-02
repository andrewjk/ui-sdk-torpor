export { default as AlertDialog } from "./alert-dialog/AlertDialog.torp";
// The parts are Dialog's: the alert dialog's slots and state are the dialog's.
export { default as AlertDialogTrigger } from "./dialog/DialogTrigger.torp";
export { default as AlertDialogBackdrop } from "./dialog/DialogBackdrop.torp";
export { default as AlertDialogContent } from "./dialog/DialogContent.torp";
export { default as AlertDialogTitle } from "./dialog/DialogTitle.torp";
export { default as AlertDialogDescription } from "./dialog/DialogDescription.torp";
export { default as AlertDialogClose } from "./dialog/DialogClose.torp";
export { default as AlertDialogShortcut } from "./dialog/DialogShortcut.torp";
export { confirm, createAlertDialogController, createConfirm } from "@ui-sdk/core/alert-dialog";
export type {
	AlertDialogBackdropState,
	AlertDialogCloseActionDetails,
	AlertDialogCloseProps,
	AlertDialogCloseState,
	AlertDialogContentProps,
	AlertDialogContentState,
	AlertDialogController,
	AlertDialogOpenChangeReason,
	AlertDialogOptions,
	AlertDialogPayloadChangeReason,
	AlertDialogPrimitive,
	AlertDialogShortcutProps,
	AlertDialogShortcutState,
	AlertDialogTriggerProps,
	AlertDialogTriggerState,
	ConfirmEntry,
	ConfirmOptions,
} from "@ui-sdk/core/alert-dialog";
