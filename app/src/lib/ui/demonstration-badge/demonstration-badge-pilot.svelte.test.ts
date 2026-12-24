/** The badge once the pilot is open (frontend#911): its words, and its long text on a small phone. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import DemonstrationBadge from './demonstration-badge.svelte';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));

const OWN =
	'Your pilot rating is calculated from your real matches. Every match that counts helps build and improve OPEN, and your confirmed matches will count when official ratings launch. Your number may change as we refine the system.';
const ANY =
	'Pilot ratings are calculated from real matches. Every match that counts helps build and improve OPEN, and confirmed matches will count when official ratings launch. These numbers may change as we refine the system.';

const NAME = 'Pilot rating, what this means';
const badge = () => page.getByRole('button', { name: NAME, exact: true });
const popover = () => page.getByRole('dialog', { name: NAME, exact: true });

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('style');
	document.documentElement.style.fontSize = '';
	delete document.documentElement.dataset.theme;
	await page.viewport(1280, 800);
});

describe('the badge with the pilot open', () => {
	it.each([
		['the text without "your" when nothing says whose rating it is', {}, ANY],
		['the own text beside your own rating', { yours: true }, OWN],
		['the text it is given', { yours: true, text: 'A made-up text.' }, 'A made-up text.']
	])('says Pilot rating, and opens %s', async (_, props, text) => {
		await render(DemonstrationBadge, props);
		await expect.element(badge()).toHaveTextContent('Pilot rating');
		await badge().click();
		await expect.element(popover()).toHaveTextContent(text);
	});

	it('takes another label, also in both names', async () => {
		await render(DemonstrationBadge, { label: 'Test results' });
		const other = page.getByRole('button', { name: 'Test results, what this means', exact: true });
		await expect.element(other).toHaveTextContent('Test results');
		await other.click();
		await expect
			.element(page.getByRole('dialog', { name: 'Test results, what this means', exact: true }))
			.toBeVisible();
	});

	it.each([
		['light', 16],
		['dark', 260],
		['light', 500]
	])(
		'is all on a 320 x 568 screen with 200%% text and reads to its end by keyboard (%s, %ipx down)',
		async (theme, top) => {
			await page.viewport(320, 568);
			document.documentElement.style.fontSize = '200%';
			document.documentElement.dataset.theme = theme;
			document.body.style.margin = '0';
			document.body.style.padding = `${top}px 16px 0`;
			await render(DemonstrationBadge, { yours: true });
			(badge().element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await expect.element(popover()).toBeVisible();
			const box = popover().element() as HTMLElement;
			await vi.waitFor(() => {
				const { left, right, top, bottom } = box.getBoundingClientRect();
				expect([left >= 0, right <= 320, top >= 0, bottom <= 568]).toEqual([
					true,
					true,
					true,
					true
				]);
			});
			const root = document.documentElement;
			expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
			expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
			// It is taller than its room, so this is the case that has to scroll.
			expect(box.scrollHeight).toBeGreaterThan(box.clientHeight);
			await userEvent.keyboard('{End}');
			await vi.waitFor(() => {
				const text = box.querySelector('p')!.getBoundingClientRect();
				expect(text.bottom).toBeLessThanOrEqual(box.getBoundingClientRect().bottom);
			});
		}
	);
});
