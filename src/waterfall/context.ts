import type { Context } from "../instance.ts";

const RowKey = Symbol("waterfall-row");

type RowContext = { partProps: () => { value: string } };

function useRow($context: Context) {
	const row = $context[RowKey] as RowContext | undefined;
	if (!row) {
		throw new Error(
			"Waterfall row headers, indicators, cells and bars must be used inside <WaterfallRow>.",
		);
	}
	return row;
}

export { type RowContext, RowKey, useRow };
