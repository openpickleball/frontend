import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RecordFigures from './record-figures.svelte';

// Made-up numbers.
const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

describe('RecordFigures', () => {
	it('shows Wins, Losses and Played as sent, a tie included', async () => {
		const screen = await render(RecordFigures, {
			record: { wins: 3, losses: 1, matchesPlayed: 5 }
		});
		const list = screen.container.querySelector('dl');
		expect(list).not.toBeNull();
		expect([...list!.querySelectorAll('dt')].map(text)).toEqual(['Wins', 'Losses', 'Played']);
		expect([...list!.querySelectorAll('dd')].map(text)).toEqual(['3', '1', '5']);
	});

	it('draws the figures smaller when quiet', async () => {
		const loud = await render(RecordFigures, { record: { wins: 1, losses: 0, matchesPlayed: 1 } });
		expect(loud.container.querySelector('dd')?.classList.contains('text-xl')).toBe(true);
		loud.unmount();
		const quiet = await render(RecordFigures, {
			record: { wins: 1, losses: 0, matchesPlayed: 1 },
			quiet: true
		});
		expect(quiet.container.querySelector('dd')?.classList.contains('text-lg')).toBe(true);
	});
});
