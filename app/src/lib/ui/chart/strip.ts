/**
 * Pure helpers for a strip under a chart (frontend#791): one band per mark, joined into runs of
 * the same key, and where each run's word goes. Nothing here works a value out: the key of each
 * mark is what the page was sent.
 */

/** One mark on the chart: its x, the key it carries, and the line segment it belongs to. */
export type StripMark<K extends string> = {
	readonly x: number;
	readonly key: K;
	/** Marks in different segments never join, so the strip breaks where the line breaks. */
	readonly segment: number;
};

/** A run of marks with the same key, from `from` to `to` in pixels. */
export type StripRun<K extends string> = {
	readonly key: K;
	readonly from: number;
	readonly to: number;
	/** The index of the run's first mark. */
	readonly first: number;
	/** The index of the run's last mark. */
	readonly last: number;
};

/**
 * Each mark owns the band halfway to its neighbours, the same band the pointer uses, and the first
 * and last marks reach the plot's edges. Neighbouring marks with the same key in the same segment
 * join into one run.
 */
export function stripRuns<K extends string>(
	marks: readonly StripMark<K>[],
	left: number,
	right: number
): StripRun<K>[] {
	const runs: StripRun<K>[] = [];
	marks.forEach((mark, index) => {
		const before = marks[index - 1];
		const after = marks[index + 1];
		const from = before ? (before.x + mark.x) / 2 : left;
		const to = after ? (mark.x + after.x) / 2 : right;
		const run = runs.at(-1);
		if (run && run.key === mark.key && before?.segment === mark.segment) {
			runs[runs.length - 1] = { ...run, to, last: index };
		} else {
			runs.push({ key: mark.key, from, to, first: index, last: index });
		}
	});
	return runs;
}

/** Where a run's word sits: its x and which end of the text is there. */
export type StripWord = { readonly x: number; readonly anchor: 'start' | 'end' };

/**
 * Words left to right, each under its run's start. The last run's word may end at `right`
 * instead, when it would not fit before it. A word that would come within `gap` of the word
 * before it is left out (null): the tooltip and the caption still say it. Widths are estimated
 * from the length, `charWidth` pixels a character.
 */
export function placeWords(
	runs: readonly { readonly from: number }[],
	words: readonly string[],
	right: number,
	{ charWidth = 7, gap = 8 }: { charWidth?: number; gap?: number } = {}
): (StripWord | null)[] {
	let end = -Infinity;
	return runs.map((run, index) => {
		const width = (words[index]?.length ?? 0) * charWidth;
		let word: StripWord = { x: run.from, anchor: 'start' };
		if (index === runs.length - 1 && run.from + width > right) word = { x: right, anchor: 'end' };
		const start = word.anchor === 'end' ? word.x - width : word.x;
		if (start < end + gap) return null;
		end = start + width;
		return word;
	});
}
