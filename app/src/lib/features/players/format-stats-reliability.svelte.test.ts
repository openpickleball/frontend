import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import FormatStats from './format-stats.svelte';
import { STATS, formatStats, loadedStats } from './stats-testing.js';

// Another player's profile shows reliability once, on the rating tiles, so its stats show the
// mean partner and opponent ratings with no reliability line. Made-up stats.

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const blocks = () => page.getByTestId('format-stats').getByRole('listitem');
const figures = (block: Element) =>
	[...block.querySelectorAll('dl > div')].map(
		(pair) => `${text(pair.querySelector('dt')!)}: ${text(pair.querySelector('dd')!)}`
	);

describe('FormatStats with reliability={false}', () => {
	it('shows the mean ratings with no reliability line', async () => {
		const screen = await render(FormatStats, {
			view: await loadedStats(STATS),
			reliability: false
		});
		await expect.element(blocks().first()).toBeVisible();
		const doubles = blocks().elements()[1];
		expect(figures(doubles).slice(-2)).toEqual([
			'Average partner rating: 3.51',
			'Average opponent rating: 3.41'
		]);
		expect(screen.container.textContent).not.toMatch(/Reliability|out of 100/);
	});

	it('still leaves out a mean the backend sent without its reliability', async () => {
		const formats = [formatStats({ averagePartnerReliability: null })];
		await render(FormatStats, {
			view: await loadedStats({ demonstration: true, formats }),
			reliability: false
		});
		await expect.element(blocks().first()).toBeVisible();
		const [block] = blocks().elements();
		expect(figures(block).some((line) => line.startsWith('Average partner rating'))).toBe(false);
		expect(figures(block)).toContain('Average opponent rating: 3.41');
	});

	it('shows the reliability line by default, as the Ratings tab does', async () => {
		await render(FormatStats, { view: await loadedStats(STATS) });
		await expect.element(blocks().first()).toBeVisible();
		const doubles = blocks().elements()[1];
		expect(figures(doubles)).toContain('Average partner rating: 3.51 Reliability: 62 out of 100');
	});
});
