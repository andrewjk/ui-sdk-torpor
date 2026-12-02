import type { Context } from "../instance.ts";

const ItemKey = Symbol("rating-item");

type RatingItemContext = { index: number; step: () => number };

function useRatingItem($context: Context) {
	const context = $context[ItemKey] as RatingItemContext | undefined;
	if (!context) {
		throw new Error("RatingItem must be used inside <Rating>.");
	}
	return context;
}

export { ItemKey, type RatingItemContext, useRatingItem };
