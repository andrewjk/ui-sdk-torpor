// Helpers for building custom parts on the same primitives the components use.
export { createParts, type CreatePartsOptions, type Parts } from "./create-parts.ts";
export { default as Part } from "./Part.torp";
export {
	type PartBinding,
	plainPart,
	type PrimitiveHandle,
	provideInstance,
	useHandle,
	useHandlePart,
	useId,
	usePart,
	usePrimitive,
} from "./adapter.ts";
