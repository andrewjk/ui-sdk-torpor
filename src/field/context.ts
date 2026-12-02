import type { field, fieldSet } from "@ui-sdk/core/field";
import {
	checkFieldOutside,
	fieldControlId,
	fieldOutsideAttrs,
	fieldOutsideState,
	type FieldOutsideSlot,
	madeLabel,
} from "@ui-sdk/core/renderer";
import type { Context } from "../instance.ts";
import { type PartWrap, plainPart, type PrimitiveHandle, useHandlePart } from "../use-primitive.ts";

type FieldContext = PrimitiveHandle<typeof field> & {
	name: () => string | undefined;
	disabled: () => boolean | undefined;
};

type FieldSetContext = PrimitiveHandle<typeof fieldSet>;

const FieldKey = Symbol("field");
const FieldSetKey = Symbol("field-set");
// What a FieldDescription describes: the nearest Field, or a FieldSet when no
// Field is closer.
const DescribedKey = Symbol("field-described");

/** The field around a part, or undefined outside any. */
const useField = (context: Context): FieldContext | undefined =>
	context[FieldKey] as FieldContext | undefined;

// A part outside any Field: a plain element with no field wiring, so a
// FieldLabel is a native <label> that labels the control it wraps. It's
// checked once it's in the page.
const outsidePart = (slot: FieldOutsideSlot) =>
	plainPart(fieldOutsideState, fieldOutsideAttrs(slot), (el) => {
		if (slot === "label" || slot === "control") {
			checkFieldOutside(el, slot);
		}
	});

/** What `useFieldControl().control()` returns: how a control takes its field's part. */
type FieldControlBinding = PartWrap;

/**
 * Controls inside a field take its name and disabled state, and its ids and
 * validity through the field's control slot. Null outside a field. Call it
 * in the control's script, before its own primitive, since the options read
 * the field's name.
 */
function useFieldControl(context: Context) {
	const field = context[FieldKey] as FieldContext | undefined;
	if (!field) {
		return null;
	}
	return {
		name: field.name,
		disabled: field.disabled,
		// The field's part for its control, keyed by the id the control's author
		// gave. Without one, the control takes the field's, so the label points
		// at it from the server's HTML on. Call it once in the control's script.
		// `merge` merges the field's attributes into the control's props, which
		// stays its own part for styling, and the field decides the id.
		// `describedBy` is the control's own description, which stays ahead of
		// the field's. The control's element binds to both parts.
		control(
			id: () => string | null | undefined,
			describedBy?: () => string | null | undefined,
		): FieldControlBinding {
			const part = useHandlePart(field, "control", () => ({
				id: id() ?? undefined,
				describedBy: describedBy?.() ?? undefined,
			}));
			return {
				// The field's label names the control over the control's own, like a
				// ComboboxLabel's, but not over the author's.
				merge: (props) => {
					const label = props["aria-labelledby"];
					const merged = part.slot({
						...props,
						id: undefined,
						"aria-labelledby": madeLabel(label as string | undefined) ? undefined : label,
					});
					return {
						...merged,
						"aria-labelledby": merged["aria-labelledby"] ?? label,
						"data-slot": props["data-slot"],
					};
				},
				attach: part.attach,
			};
		},
	};
}

function useFieldControlId(context: Context): string | undefined {
	const field = useField(context);
	return field ? fieldControlId(field.api.id) : undefined;
}

export {
	DescribedKey,
	type FieldContext,
	type FieldControlBinding,
	FieldKey,
	type FieldSetContext,
	FieldSetKey,
	outsidePart,
	useField,
	useFieldControl,
	useFieldControlId,
};
