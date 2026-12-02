import type { Context } from "../instance.ts";

// The id of the token whose content is being rendered.
const TokenKey = Symbol("token-input-token");

function useTokenId($context: Context, part: string) {
	const id = $context[TokenKey] as string | undefined;
	if (!id) {
		throw new Error(`<${part}> must be used inside the token snippet.`);
	}
	return id;
}

export { TokenKey, useTokenId };
