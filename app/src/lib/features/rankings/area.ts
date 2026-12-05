import { EVERYWHERE, type RankingArea } from './rankings.js';

/**
 * The Area picker on Rankings: everywhere, the player's own region, and their own city in it.
 * Adapted from PR #451 (Carlo Cirrincione). The places are the player's own, as the backend holds
 * them: the app never types, guesses or edits one, and sends it back unchanged.
 */
export const AREA_CHOICES = ['everywhere', 'region', 'city'] as const;
export type AreaChoice = (typeof AREA_CHOICES)[number];

export type AreaOption = { value: AreaChoice; label: string };

/** No picker, or the picker to draw with its options, Everywhere first. */
export type AreaControl =
	{ kind: 'none' } | { kind: 'segmented' | 'select'; options: AreaOption[] };

/**
 * The most characters the labels may have together for a segmented control, by how many there
 * are. A segmented control never wraps, and two or three short pills already fill the 280px page
 * column of a 320px phone, so past this the picker is a select. It counts characters, so it holds
 * for ordinary names, with a little room for wide letters: the browser test in
 * `rankings-page.svelte.test.ts` checks the most it lets through inside the column.
 */
export const AREA_BUDGET: Readonly<Record<2 | 3, number>> = { 2: 21, 3: 18 };

const isSet = (text: string) => text.trim() !== '';

/**
 * The picker for the player's place. None without a region: the backend needs a region for a
 * city too. No city choice without a city.
 */
export function areaControl(place: RankingArea): AreaControl {
	if (!isSet(place.region)) return { kind: 'none' };
	const options: AreaOption[] = [
		{ value: 'everywhere', label: 'Everywhere' },
		{ value: 'region', label: place.region },
		...(isSet(place.city) ? [{ value: 'city' as const, label: place.city }] : [])
	];
	const length = options.reduce((sum, option) => sum + [...option.label.trim()].length, 0);
	const budget = AREA_BUDGET[options.length as 2 | 3];
	return { kind: length <= budget ? 'segmented' : 'select', options };
}

/** The choice as the player can use it: one their place does not allow reads as everywhere. */
export function usableArea(choice: AreaChoice, place: RankingArea): AreaChoice {
	if (!isSet(place.region)) return 'everywhere';
	if (choice === 'city' && !isSet(place.city)) return 'everywhere';
	return choice;
}

/** The area to ask the backend for: the player's own region, or their city with its region. */
export function areaFor(choice: AreaChoice, place: RankingArea): RankingArea {
	switch (usableArea(choice, place)) {
		case 'region':
			return { region: place.region, city: '' };
		case 'city':
			return { region: place.region, city: place.city };
		default:
			return EVERYWHERE;
	}
}

/** The name an area goes by on the page: its city, else its region, else null for everywhere. */
export function areaName(area: RankingArea): string | null {
	if (isSet(area.city)) return area.city;
	if (isSet(area.region)) return area.region;
	return null;
}
