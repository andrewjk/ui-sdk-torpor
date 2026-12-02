import type { passwordInput } from "@ui-sdk/core/password-input";
import type { useFieldControl } from "../field/context.ts";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

type PasswordInputContext = PrimitiveHandle<typeof passwordInput> & {
	field: ReturnType<typeof useFieldControl>;
	value: () => string | undefined;
	defaultValue: () => string | undefined;
};

const PasswordInputKey = Symbol("password-input");

function usePasswordInput($context: Context, part: string) {
	const context = $context[PasswordInputKey] as PasswordInputContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <PasswordInput>.`);
	}
	return context;
}

export { type PasswordInputContext, PasswordInputKey, usePasswordInput };
