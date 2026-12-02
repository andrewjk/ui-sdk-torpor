import { ToolbarKey, type ToolbarContext } from "../toolbar-context.ts";
import type { Context } from "../instance.ts";

function useToolbar($context: Context) {
	const context = $context[ToolbarKey] as ToolbarContext | undefined;
	if (!context) {
		throw new Error("Toolbar parts must be used inside <Toolbar>.");
	}
	return context;
}

export { useToolbar };
