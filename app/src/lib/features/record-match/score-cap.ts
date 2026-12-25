/**
 * The score cap's text as a number, or null when it is empty. Anything else that is not a whole
 * number becomes NaN, which the rules refuse. The field and a stored draft hold at most three
 * digits. A correction starts from the match's own cap, which can be longer if another app recorded
 * it, so any length is read.
 */
export function capOf(text: string): number | null {
	const trimmed = text.trim();
	if (trimmed === '') return null;
	return /^-?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}
