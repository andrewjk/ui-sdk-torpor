import type { navigationMenu } from "@ui-sdk/core/navigation-menu";
import type { PopupContainer } from "../popup.ts";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type NavigationMenuContext = PrimitiveHandle<typeof navigationMenu>;

// The item a part is in, by value, read when needed so parts follow a new
// `value`. Null inside a nested menu's root until its own items.
const ItemKey = Symbol("navigation-menu-item");
// Where popups render. Set on <NavigationMenu>, or on the part.
const ContainerKey = Symbol("navigation-menu-container");

type ItemContext = () => string | null;
type ContainerContext = () => PopupContainer;

function useItem($context: Context, part: string) {
	const value = $context[ItemKey] as ItemContext | undefined;
	if (value?.() == null) {
		throw new Error(`<NavigationMenu${part}> must be used inside <NavigationMenuItem>.`);
	}
	return value as () => string;
}

export {
	type ContainerContext,
	ContainerKey,
	type ItemContext,
	ItemKey,
	type NavigationMenuContext,
	useItem,
};
