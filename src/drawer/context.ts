import type { drawer as drawerPrimitive } from "@ui-sdk/core/drawer";
import type { PopupContainer } from "../popup.ts";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type DrawerHandle = PrimitiveHandle<typeof drawerPrimitive>;

type DrawerContext = {
	/** The instance the parts bind to. */
	handle: DrawerHandle;
	/** Where the drawer renders, from the root's `container`. */
	container: () => PopupContainer;
};

const DrawerKey = Symbol("drawer");
// The trigger a Shortcut part sits in: its shortcut, and the drawer it opens.
// A trigger connected through a controller sits outside the drawer, so its
// drawer comes from here.
const TriggerKey = Symbol("drawer-trigger");

type TriggerContext = {
	shortcut: () => string | undefined;
	drawer: () => DrawerContext | undefined;
};

function useDrawer($context: Context) {
	const context = $context[DrawerKey] as DrawerContext | undefined;
	if (!context) {
		throw new Error("Drawer parts must be used inside <Drawer>.");
	}
	return context;
}

export {
	type DrawerContext,
	type DrawerHandle,
	DrawerKey,
	type TriggerContext,
	TriggerKey,
	useDrawer,
};
