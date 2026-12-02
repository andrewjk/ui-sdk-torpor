import type { TimelineStatus } from "@ui-sdk/core/timeline";
import type { Context } from "../instance.ts";

// The value and status of the event a marker, connector, time, title or
// description belongs to.
const ItemKey = Symbol("timeline-item");

type ItemContext = {
	value: () => string;
	status: () => TimelineStatus | undefined;
};

function useItem($context: Context) {
	const item = $context[ItemKey] as ItemContext | undefined;
	if (!item) {
		throw new Error(
			"Timeline markers, connectors, times, titles and descriptions must be used inside <TimelineItem>.",
		);
	}
	return item;
}

export { type ItemContext, ItemKey, useItem };
