import type { calendar, CalendarGridState } from "@ui-sdk/core/calendar";
import type { PrimitiveHandle } from "../use-primitive.ts";
import type { Context } from "../instance.ts";

// The calendar the parts render: a Calendar, or the one inside a Date Picker,
// whose primitive has the same parts.
type CalendarContext = PrimitiveHandle<typeof calendar>;

// A grid's offset and state, for the rows and days inside it.
type CalendarGridContext = {
	readonly offset: number;
	readonly state: CalendarGridState;
};

const CalendarKey = Symbol("calendar");
const CalendarGridKey = Symbol("calendar-grid");

function useCalendar($context: Context, part: string) {
	const context = $context[CalendarKey] as CalendarContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <Calendar> or <DatePickerContent>.`);
	}
	return context;
}

function useCalendarGrid($context: Context, part: string) {
	const context = $context[CalendarGridKey] as CalendarGridContext | undefined;
	if (!context) {
		throw new Error(`${part} must be used inside <CalendarGrid>.`);
	}
	return context;
}

// The grid a day is in, if any. A day outside one belongs to the first month shown.
function useOptionalGrid($context: Context) {
	return $context[CalendarGridKey] as CalendarGridContext | undefined;
}

// The offsets of the months shown, from 0, for a grid each. At least one.
function monthOffsets(months: number | undefined) {
	return Array.from({ length: Math.max(1, Math.floor(months ?? 1) || 1) }, (_, offset) => offset);
}

export {
	type CalendarContext,
	type CalendarGridContext,
	CalendarGridKey,
	CalendarKey,
	monthOffsets,
	useCalendar,
	useCalendarGrid,
	useOptionalGrid,
};
