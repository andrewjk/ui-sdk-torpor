import {
	createAsyncOptions,
	type AsyncOptionsContext,
	type AsyncOptionsOptions,
	type AsyncOptionsState,
} from "@ui-sdk/core/async-options";
import { $onmount, $run, $watch } from "@torpor/view";

/**
 * Options loaded for what the user types, latest first. Returns the state,
 * which reading tracks, and `setQuery`, for a combobox with `filter={false}`.
 * Call it in a component's script.
 */
function useAsyncOptions<Item>(
	load: (
		query: string,
		context: AsyncOptionsContext,
	) => Promise<Item[] | { items: Item[]; hasMore?: boolean }>,
	options?: AsyncOptionsOptions,
) {
	// A component's script runs on the server too, so an `immediate` load
	// starts once it mounts. Until then it shows as loading, so nothing says
	// "no match" first.
	const helper = createAsyncOptions<Item>(load, { ...options, immediate: false });
	const immediate = !!options?.immediate;
	const initial = helper.getState();
	const box = $watch(
		{
			state: (immediate ? { ...initial, status: "loading" } : initial) as AsyncOptionsState<Item>,
		},
		{ shallow: true },
	);
	const unsubscribe = helper.subscribe(() => (box.state = helper.getState()));
	$onmount(() => {
		if (immediate && helper.getState() === initial) {
			helper.reload();
		}
	});
	$run(() => () => {
		unsubscribe();
		helper.cancel();
	});
	return {
		/** The items, the status, whether more pages exist and the last error. Reading it tracks it. */
		get state() {
			return box.state;
		},
		setQuery: helper.setQuery,
		reload: helper.reload,
		loadMore: helper.loadMore,
	};
}

export { useAsyncOptions };
