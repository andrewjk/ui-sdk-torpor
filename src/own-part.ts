// A data component renders a part itself, like a data select's list, unless
// the app renders one among its children. A part counts while it's on the
// page, so one removed from an `@if` hands rendering back to the root.
import type { Context } from "./instance.ts";
import { $peek, $run, $watch } from "@torpor/view";

type Claim = () => () => void;

/** For a data root: whether its children render the part under `key`. Reading it tracks it. */
function useOwnPart(context: Context, key: symbol): () => boolean {
	const claims = $watch({ owners: 0 });
	context[key] = (() => {
		$peek(() => claims.owners++);
		return () => $peek(() => claims.owners--);
	}) satisfies Claim;
	return () => claims.owners > 0;
}

/** For the part: tells the root around it that the app renders it, until it leaves the page. */
function claimOwnPart(context: Context, key: symbol): void {
	// Untracked, so the root's block that renders this part doesn't depend on the count.
	const release = $peek(() => (context[key] as Claim | undefined)?.());
	if (release) {
		$run(() => release);
	}
}

export { claimOwnPart, useOwnPart };
