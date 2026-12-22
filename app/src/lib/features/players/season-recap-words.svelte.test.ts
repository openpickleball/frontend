import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import SeasonRecapLink from './season-recap-link.svelte';
import { recapUnlock } from './season-recap.js';
import { sparseOf } from './season-recap-testing.js';

// The matches behind a season recap can include a player's own report that an organizer or an app
// confirmed. It is not rated until a player on each team confirms it, so the recap never calls its
// matches "matches that count" (frontend#807).

const COUNTS = /that counts?\b/;

describe('the words about the matches in a season recap', () => {
	it.each([
		[2026, 3, 'OPEN has 3 matches for your 2026 recap so far.', 'Play 2 more to see it.'],
		[2026, 1, 'OPEN has 1 match for your 2026 recap so far.', 'Play 4 more to see it.'],
		[2025, 3, 'OPEN has 3 matches for your 2025 recap.', 'A recap needs 5 matches.'],
		[2025, 1, 'OPEN has 1 match for your 2025 recap.', 'A recap needs 5 matches.']
	])('for %i with %i played do not say that they count', (year, played, text, unlock) => {
		const said = recapUnlock(sparseOf(played, { year }), 2026);
		expect(said).toEqual({ text, unlock });
		expect(`${said.text} ${said.unlock}`).not.toMatch(COUNTS);
	});

	it.each([
		[2026, 'Your 2026 so far, in numbers.'],
		[2025, 'Your 2025, in numbers.']
	])('on the way in to %i do not say that they count', async (year, text) => {
		await render(SeasonRecapLink, { code: 'P-AAAA-AAAA', year, thisYear: 2026 });
		const section = page.getByRole('region', { name: 'Season recap' });
		await expect.element(section).toBeVisible();
		expect(section.element().textContent).toContain(text);
		expect(section.element().textContent).not.toMatch(COUNTS);
	});
});
