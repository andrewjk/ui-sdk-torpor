import { tabs } from "@ui-sdk/core/tabs";
import { createParts } from "./create-parts.ts";

const parts = createParts(tabs, {
	root: "div",
	list: "div",
	tab: "button",
	"tab-icon": "span",
	indicator: "span",
	panel: "div",
});

/** Layered sections of content, one shown at a time. Bind `&value` to control it. */
export const Tabs = parts.Root;
/** The tabs, in a row or a column. */
export const TabsList = parts.List;
/** A tab. Selecting it shows the panel with the same `value`. */
export const TabsTab = parts.Tab;
/** An icon in a tab. */
export const TabsTabIcon = parts.TabIcon;
/** A line under the selected tab, sized and placed with CSS variables. */
export const TabsIndicator = parts.Indicator;
/** The content of the tab with the same `value`, shown while that tab is selected. */
export const TabsPanel = parts.Panel;

export { createTabsController } from "@ui-sdk/core/tabs";
export type {
	TabsApi,
	TabsChangeOptions,
	TabsController,
	TabsDirection,
	TabsIndicatorProps,
	TabsIndicatorState,
	TabsListState,
	TabsOptions,
	TabsOrientation,
	TabsPanelProps,
	TabsPanelState,
	TabsPrimitive,
	TabsState,
	TabsTabIconProps,
	TabsTabIconState,
	TabsTabProps,
	TabsTabState,
	TabsValueChangeReason,
} from "@ui-sdk/core/tabs";
