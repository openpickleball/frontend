/** The table of matches with rows of a file not recorded yet (plan `review-before-recording`). */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import type { MatchTableRow } from '../match-table.js';
import MatchTable from './match-table.svelte';

const row = (number: number, overrides: Partial<MatchTableRow> = {}): MatchTableRow => ({
	key: String(number),
	row: number,
	href: null,
	first: 'Pat Example',
	second: 'Kit Example',
	decided: true,
	date: '10 Oct 2026',
	scores: '11-7, 9-11, 11-4',
	badge: { label: 'Ready', variant: 'confirmed' },
	notes: [],
	...overrides
});
const open = (rows: MatchTableRow[], noWinners = false) =>
	render(MatchTable, { label: 'Rows', groups: [{ label: null, rows }], noWinners });
const table = () => page.getByRole('table', { name: 'Rows' });
const cells = () => table().getByRole('row').nth(1).getByRole('cell');

describe.each([320, 1280])('a table of file rows at %ipx', (width) => {
	it('starts each row with its row number', async () => {
		await page.viewport(width, 800);
		await open([row(7)]);
		await expect.element(table().getByRole('columnheader').first()).toHaveTextContent('Row');
		await expect.element(cells().first()).toHaveTextContent('Row 7');
		expect(cells().elements()).toHaveLength(6);
		expect(page.getByRole('link').elements()).toHaveLength(0);
	});

	it('shows every badge of a row', async () => {
		await page.viewport(width, 800);
		const warning = (label: string) => ({ label, variant: 'warning' }) as const;
		await open([row(7, { badge: warning('Check name'), moreBadges: [warning('Would be held')] })]);
		await expect.element(cells().last().getByText('Check name')).toBeVisible();
		await expect.element(cells().last().getByText('Would be held')).toBeVisible();
	});

	it('has one Teams column, and calls nobody a winner, when no row has one', async () => {
		await page.viewport(width, 800);
		await open([row(7, { decided: false, lead: '' })], true);
		const heads = table().getByRole('columnheader').elements();
		expect(heads.map((head) => head.textContent)).toEqual([
			'Row',
			'Teams',
			'Date',
			'Score',
			'Status'
		]);
		await expect.element(cells().nth(1)).toHaveTextContent('Pat Example against Kit Example');
		expect(table().element().textContent).not.toMatch(/winner|loser/i);
	});

	it('fits a long word of the file in the page', async () => {
		await page.viewport(width, 800);
		const long = `${'W'.repeat(100)}…`;
		await open([
			row(7, {
				decided: false,
				lead: '',
				first: long,
				second: long,
				date: long,
				scores: `${long}-${long}, 1-2`,
				notes: [long]
			})
		]);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
		const box = document.querySelector('[data-slot="table-container"]')!;
		expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
	});
});
