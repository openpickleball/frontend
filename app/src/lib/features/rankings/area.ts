/**
 * The Area control on Rankings: Everywhere, the player's region and their city. It is a
 * segmented control while the names fit a 320px phone on one line, else a select. It is left out
 * when the player has no region (the backend's city needs a region).
 */
import type { RankingArea } from './rankings.js';

/**
 * Most characters the labels may have together for a segmented control, by how many there are.
 * A segmented control never wraps (app/AGENTS.md), and the pills of three short labels already
 * fill a 320px phone, so the budget is small. It counts characters, so it holds for ordinary
 * names: the browser test in `rankings-page.svelte.test.ts` checks the most the budget lets
 * through at 320px, in mixed-case letters.
 */
export const AREA_BUDGET: Readonly<Record<2 | 3, number>> = { 2: 26, 3: 20 };

export type AreaValue = 'everywhere' | 'region' | 'city';

export type AreaChoices =
	| { kind: 'none' }
	| {
			kind: 'segmented' | 'select';
			options: { value: AreaValue; label: string }[];
	  };

/**
 * The control to draw for the player's `region` and `city` (empty when not set).
 * No region means no choice: the backend needs a region for a city, and the player gave none.
 */
export function areaChoices(region: string, city: string): AreaChoices {
	const r = region.trim();
	const c = city.trim();
	if (r === '') return { kind: 'none' };
	const options: { value: AreaValue; label: string }[] = [
		{ value: 'everywhere', label: 'Everywhere' },
		{ value: 'region', label: r },
		...(c === '' ? [] : [{ value: 'city' as const, label: c }])
	];
	const length = options.reduce((sum, option) => sum + [...option.label].length, 0);
	const budget = AREA_BUDGET[options.length as 2 | 3];
	return { kind: length <= budget ? 'segmented' : 'select', options };
}

/** What the backend is asked for a choice: the player's own place, as they wrote it. */
export function areaFor(value: AreaValue, region: string, city: string): RankingArea {
	if (value === 'region') return { region: region.trim() };
	if (value === 'city' && city.trim() !== '') return { region: region.trim(), city: city.trim() };
	return null;
}
