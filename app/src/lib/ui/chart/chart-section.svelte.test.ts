import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import Fixture from './chart-section-fixture.test.svelte';

const section = () => page.getByRole('region', { name: 'Matches by month', exact: true });
const details = () => section().element().querySelector('details');
const numbers = () => page.getByText('See the numbers');
const table = () => details()!.querySelector('table')!;

describe('a full chart section', () => {
	it('draws the summary, the chart, then the numbers closed', async () => {
		await render(Fixture, { state: 'full' });
		await expect
			.element(section().getByText('Made-up matches by month, 3 in September.'))
			.toBeVisible();
		await expect.element(page.getByTestId('made-up-chart')).toBeVisible();
		const order = [
			page.getByTestId('chart-summary').element(),
			page.getByTestId('made-up-chart').element(),
			details()!
		];
		for (let index = 1; index < order.length; index += 1) {
			expect(
				order[index - 1].compareDocumentPosition(order[index]) & Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy();
		}
		expect(details()?.open).toBe(false);
		await expect.element(table()).not.toBeVisible();
		expect(page.getByTestId('chart-unlock').elements()).toHaveLength(0);
	});

	it('opens and closes See the numbers by keyboard, Enter and Space', async () => {
		await render(Fixture, { state: 'full' });
		(numbers().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(table()).toBeVisible();
		await userEvent.keyboard(' ');
		await expect.element(table()).not.toBeVisible();
		await userEvent.keyboard(' ');
		await expect.element(table()).toBeVisible();
	});

	it('holds a table with a caption, column headers and row headers, as given', async () => {
		await render(Fixture, { state: 'full' });
		await numbers().click();
		const table = page.getByRole('table', { name: 'Made-up matches by month' });
		await expect.element(table).toBeVisible();
		const heads = table.getByRole('columnheader').elements();
		expect(heads.map((head) => head.textContent?.trim())).toEqual(['Month', 'Matches']);
		expect(heads.every((head) => head.getAttribute('scope') === 'col')).toBe(true);
		const rowHeads = table.getByRole('rowheader').elements();
		expect(rowHeads.map((head) => head.textContent?.trim())).toEqual(['Sep 2026', 'Oct 2026']);
		expect(rowHeads.every((head) => head.getAttribute('scope') === 'row')).toBe(true);
		expect(
			table
				.getByRole('cell')
				.elements()
				.map((cell) => cell.textContent?.trim())
		).toEqual(['3', '0']);
		// A wide table scrolls in a box the keyboard can reach, named by the caption.
		const box = page.getByRole('region', { name: 'Made-up matches by month', exact: true });
		await expect.element(box).toHaveAttribute('tabindex', '0');
		await expect.element(box).toHaveAttribute('data-slot', 'table-container');
		// An end-aligned column is aligned at the end in its header and its cells.
		expect(heads[1]?.classList.contains('text-right')).toBe(true);
		expect(table.getByRole('cell').first().element().classList.contains('text-right')).toBe(true);
	});

	it('has no How this works link unless given one', async () => {
		await render(Fixture, { state: 'full' });
		expect(page.getByRole('link').elements()).toHaveLength(0);
	});

	it('opens an outside How this works link in a new tab', async () => {
		await render(Fixture, { state: 'full', how: 'https://example.org/#how' });
		const link = page.getByRole('link', { name: 'How this works (opens in a new tab)' });
		await expect.element(link).toHaveAttribute('href', 'https://example.org/#how');
		await expect.element(link).toHaveAttribute('target', '_blank');
		await expect.element(link).toHaveAttribute('rel', 'noopener');
		// It wraps, so large text never widens the chart's column.
		expect(link.element().classList.contains('whitespace-normal')).toBe(true);
		expect(link.element().querySelector('svg')?.getAttribute('class')).toContain('arrow-right');
		// It comes after the numbers.
		expect(
			details()!.compareDocumentPosition(link.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('keeps an app How this works link in the same tab', async () => {
		await render(Fixture, { state: 'full', how: '/help/charts' });
		const link = page.getByRole('link', { name: 'How this works' });
		await expect.element(link).toHaveAttribute('href', '/help/charts');
		await expect.element(link).not.toHaveAttribute('target');
	});
});

describe('an empty or sparse chart section', () => {
	it('says what it has and what unlocks the rest, with no chart and no numbers', async () => {
		await render(Fixture, {
			state: 'empty',
			unlock: {
				text: 'No matches yet.',
				unlock: 'Play a match that counts to start this chart.',
				action: { href: '/record', label: 'Record a match' },
				progress: { atLeast: 30 }
			}
		});
		const unlock = page.getByTestId('chart-unlock');
		await expect.element(unlock.getByText('No matches yet.')).toBeVisible();
		await expect
			.element(unlock.getByText('Play a match that counts to start this chart.'))
			.toBeVisible();
		await expect.element(unlock.getByText('30 or more so far.')).toBeVisible();
		const action = unlock.getByRole('link', { name: 'Record a match' });
		await expect.element(action).toHaveAttribute('href', '/record');
		expect(action.element().getAttribute('data-slot')).toBe('button');
		expect(page.getByTestId('made-up-chart').elements()).toHaveLength(0);
		expect(page.getByTestId('chart-summary').elements()).toHaveLength(0);
		expect(details()).toBeNull();
	});

	it('prints community progress as sent', async () => {
		for (const [atLeast, text] of [
			[31, '31 or more so far.'],
			[1234, '1234 or more so far.'],
			[null, "We're just getting started."]
		] as const) {
			const screen = await render(Fixture, {
				state: 'sparse',
				unlock: { text: 'One match so far.', progress: { atLeast } }
			});
			await expect.element(page.getByTestId('chart-unlock').getByText(text)).toBeVisible();
			await screen.unmount();
		}
	});

	it('leaves out the optional lines', async () => {
		await render(Fixture, { state: 'empty', unlock: { text: 'No matches yet.' } });
		const unlock = page.getByTestId('chart-unlock');
		expect(unlock.element().querySelectorAll('p')).toHaveLength(1);
		expect(unlock.getByRole('link').elements()).toHaveLength(0);
	});

	it('draws what exists when a sparse chart is passed', async () => {
		await render(Fixture, {
			state: 'sparse',
			drawSparse: true,
			unlock: { text: 'One match so far.' }
		});
		await expect.element(page.getByTestId('chart-unlock')).toBeVisible();
		await expect.element(page.getByTestId('made-up-chart')).toBeVisible();
		expect(details()).toBeNull();
	});
});
