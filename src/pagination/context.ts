import type { pagination } from "@ui-sdk/core/pagination";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type PaginationContext = PrimitiveHandle<typeof pagination> & {
	// Parts are links with `getHref`, and buttons without.
	tag: () => "a" | "button";
};

const PaginationKey = Symbol("pagination");

function usePagination($context: Context, part: string) {
	const context = $context[PaginationKey] as PaginationContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <Pagination>.`);
	}
	return context;
}

export { type PaginationContext, PaginationKey, usePagination };
