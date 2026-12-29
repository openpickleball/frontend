import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import Fixture from './chart-group-fixture.test.svelte';

const group = () => page.getByRole('group', { name: 'Matches by month', exact: true });
/** What the group draws, in order: test ids, and the text of anything else. */
const parts = () =>
	[...group().element().children].map(
		(part) => part.getAttribute('data-testid') ?? part.textContent?.replace(/\s+/g, ' ').trim()
	);

describe('ChartGroup', () => {
	it('is named by an h3, and starts no section of its own', async () => {
		await render(Fixture, { state: 'full' });
		await expect
			.element(group().getByRole('heading', { level: 3, name: 'Matches by month' }))
			.toBeVisible();
		expect(page.getByRole('heading', { level: 2 }).elements()).toHaveLength(0);
	});

	it('is no group with no title, and keeps its parts when a title comes', async () => {
		const { rerender } = await render(Fixture, { state: 'full', titled: false });
		const chart = page.getByTestId('made-up-chart');
		await expect.element(chart).toBeVisible();
		const drawn = chart.element();
		// The table's `<details>` has the role by itself.
		expect(document.querySelectorAll('[role="group"]')).toHaveLength(0);
		expect(page.getByRole('heading').elements()).toHaveLength(0);
		await rerender({ titled: true });
		await expect.element(group()).toBeVisible();
		expect(chart.element()).toBe(drawn);
	});

	it('draws a full group in the order ChartSection does, then its note', async () => {
		await render(Fixture, { state: 'full', how: 'https://example.org/#how', note: 'A note.' });
		expect(parts()).toEqual([
			'Matches by month',
			'chart-summary',
			'made-up-chart',
			'chart-numbers',
			'How this works (opens in a new tab)',
			'A note.'
		]);
	});

	it('says what an empty group has and what unlocks it, with no chart or numbers', async () => {
		await render(Fixture, {
			state: 'empty',
			unlock: { text: 'No matches yet.', unlock: 'Play one.' },
			note: 'A note.'
		});
		expect(parts()).toEqual(['Matches by month', 'chart-unlock', 'A note.']);
	});

	it('draws only what a full group with no summary and no table is given, then its note', async () => {
		await render(Fixture, { state: 'full', figures: true, note: 'A note.' });
		expect(parts()).toEqual(['Matches by month', 'made-up-chart', 'A note.']);
	});

	it('draws what a sparse group is given after its words', async () => {
		await render(Fixture, { state: 'sparse', unlock: { text: 'One match so far.' } });
		expect(parts()).toEqual(['Matches by month', 'chart-unlock', 'made-up-chart']);
	});

	it.each(['full', 'sparse', 'empty'] as const)(
		'has its action after the title, and outside the heading, when %s',
		async (state) => {
			await render(Fixture, { state, action: true });
			const share = group().getByRole('button', { name: 'Share' });
			await expect.element(share).toBeVisible();
			const heading = group().getByRole('heading', { level: 3, name: 'Matches by month' });
			expect(heading.element().contains(share.element())).toBe(false);
			expect(
				heading.element().compareDocumentPosition(share.element()) &
					Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy();
			expect(group().element().firstElementChild?.contains(share.element())).toBe(true);
		}
	);

	it('has no button without an action', async () => {
		await render(Fixture, { state: 'full' });
		await expect.element(group()).toBeVisible();
		expect(group().getByRole('button').elements()).toHaveLength(0);
	});
});
