/** Dates and times for the verification screens, in the player's own time zone. */

function parts(iso: string, options: Intl.DateTimeFormatOptions): Record<string, string> | null {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return null;
	const out: Record<string, string> = {};
	for (const part of new Intl.DateTimeFormat('en-GB', options).formatToParts(date)) {
		out[part.type] = part.value;
	}
	return out;
}

/** "3 December 2026". Falls back to the text it was given. */
export function formatDay(iso: string): string {
	const p = parts(iso, { day: 'numeric', month: 'long', year: 'numeric' });
	return p ? `${p.day} ${p.month} ${p.year}` : iso;
}

/** "4 December 2026, 09:12". */
export function formatWhen(iso: string): string {
	const p = parts(iso, {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	});
	return p ? `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}` : iso;
}

/** "Friday 18 December 2026, 15:00". */
export function formatDeadline(iso: string): string {
	const p = parts(iso, {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	});
	return p ? `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}` : iso;
}
