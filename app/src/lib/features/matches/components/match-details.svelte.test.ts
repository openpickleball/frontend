import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { sampleMatch } from '../testing.js';
import MatchDetails from './match-details.svelte';

/** Each term in Details with its value, as drawn. */
async function details(overrides: Partial<Match> = {}): Promise<Record<string, string>> {
	const screen = await render(MatchDetails, { match: sampleMatch(overrides) });
	await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
	const cells = [...screen.container.querySelectorAll('dl > div')].map((cell) => [
		cell.querySelector('dt')!.textContent!.trim(),
		cell.querySelector('dd')!.textContent!.trim()
	]);
	return Object.fromEntries(cells) as Record<string, string>;
}

describe('MatchDetails on a match an app sent', () => {
	it('names the app as Sent by, with no Event and no organizer', async () => {
		const shown = await details({ sentByApp: { name: 'Marigold Match Desk' } });
		expect(shown['Sent by']).toBe('Marigold Match Desk');
		expect(shown).not.toHaveProperty('Event');
		expect(document.body.textContent).not.toMatch(/organized by/i);
	});

	it('says An app when the name is empty or blank', async () => {
		expect((await details({ sentByApp: { name: '' } }))['Sent by']).toBe('An app');
	});

	it('says An app when the name is blank', async () => {
		expect((await details({ sentByApp: { name: '   ' } }))['Sent by']).toBe('An app');
	});

	for (const [label, name] of [
		['many words', 'Northfenwickshire and Oxley Meadows Match Desk '.repeat(8).trim()],
		['one long word', 'Northfenwickshireandoxleymeadows'.repeat(10)]
	] as const) {
		it(`cuts a name of ${label} short after a few lines, inside a 320px page`, async () => {
			await page.viewport(320, 740);
			await details({ sentByApp: { name } });
			const value = page.getByText(name, { exact: true }).element() as HTMLElement;
			expect(value.scrollHeight).toBeGreaterThan(value.clientHeight);
			expect(value.getBoundingClientRect().height).toBeLessThanOrEqual(96);
			expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
		});
	}

	it('leaves an Event match and a match a player recorded as they were', async () => {
		const event = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
		const withEvent = await details({ event });
		expect(Object.keys(withEvent)).toEqual(['Games to', 'Scoring', 'Event', 'Match code']);
	});

	it('shows no Sent by on a match a player recorded', async () => {
		expect(Object.keys(await details())).toEqual(['Games to', 'Scoring', 'Match code']);
	});
});
