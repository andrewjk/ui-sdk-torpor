import { $onmount, $watch } from "@torpor/view";

/**
 * A preference's state, like `{ value: "dark" }`, or a color scheme's, as
 * `.current`. It's the server's until mounted, so the page hydrates without
 * a mismatch, and the saved value right after.
 */
function usePreference<State>(preference: {
	get: () => State;
	initialState: State;
	subscribe: (listener: () => void) => () => void;
}): { readonly current: State } {
	const box = $watch({ state: preference.initialState }, { shallow: true });
	$onmount(() => {
		// Subscribing first reads back what was saved.
		const stop = preference.subscribe(() => (box.state = preference.get()));
		box.state = preference.get();
		return stop;
	});
	return {
		/** The current state. */
		get current() {
			return box.state;
		},
	};
}

export { usePreference };
