import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import CountBars from './count-bars.svelte';

// The longest labels there are: a range of chances (frontend#803) and a month that is not over.
const ROWS = ['40% to 50%', 'Sept so far'].map((label) => ({
	key: label,
	label,
	text: '46%',
	value: 1,
	current: false
}));

it.each([320, 1280])('leaves a gap between each label and its bar at %dpx', async (width) => {
	await page.viewport(width, 800);
	try {
		// The labels are measured, so load the app's font first.
		await document.fonts.load('400 1em "Instrument Sans"');
		const { container } = await render(CountBars, { caption: 'Made up', rows: ROWS });
		const rows = () => [...container.querySelectorAll('[data-testid="count-row"]')];
		await expect.poll(rows).toHaveLength(2);
		const gaps = () =>
			rows().map((row) => {
				const label = row.querySelector('text')!.getBoundingClientRect();
				return row.querySelector('rect')!.getBoundingClientRect().left - label.right;
			});
		await expect.poll(() => Math.min(...gaps())).toBeGreaterThanOrEqual(6);
	} finally {
		await page.viewport(1024, 768);
	}
});
