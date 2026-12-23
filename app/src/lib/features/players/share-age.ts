/**
 * Who may share a card. Apart from `share-card.ts`, which draws the picture, so Home can ask
 * without downloading the drawing code (frontend#863).
 */
const ADULT_AGE = 18;
const HOUR = 3_600_000;

function lastDay(year: number, month: number): number {
	if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
	return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * Whole years old, counting the birth from the last day of the birth month, as the backend does
 * (`age_on`): a player is never counted older than they are. `on` is a UTC date.
 */
export function ageOn(birthYear: number, birthMonth: number, on: Date): number {
	const year = on.getUTCFullYear();
	const month = on.getUTCMonth() + 1;
	const day = on.getUTCDate();
	const years = year - birthYear;
	const before =
		month < birthMonth || (month === birthMonth && day < lastDay(birthYear, birthMonth));
	return before ? years - 1 : years;
}

/**
 * Whether the share card is offered: the player is 18 or over, by the backend's end-of-month rule,
 * judged on the date at UTC-12 (the earliest date on Earth), so a birthday has begun everywhere.
 * No birth year or month known means no card. This only hides a control. The picture is drawn
 * and shared on the device and nothing is sent to the backend.
 */
export function canShareCard(
	birthYear: number | null | undefined,
	birthMonth: number | null | undefined,
	now: Date = new Date()
): boolean {
	if (!Number.isInteger(birthYear) || !Number.isInteger(birthMonth)) return false;
	if ((birthMonth as number) < 1 || (birthMonth as number) > 12) return false;
	const earliest = new Date(now.getTime() - 12 * HOUR);
	return ageOn(birthYear as number, birthMonth as number, earliest) >= ADULT_AGE;
}
