/** The table of matches (plan `uploaded-matches`, criteria 3, 14 and 15). */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import type { MatchTableRow } from '../match-table.js';
import MatchTable from './match-table.svelte';

const row = (key: string, overrides: Partial<MatchTableRow> = {}): MatchTableRow => ({
	key,
	href: `/organizer/events/E-TEST-0001/matches/${key}`,
	first: 'Tamsin Vale and Oren Quill',
	second: 'Bea Marlowe and Kit Ashdown',
	decided: true,
	date: '14 Nov 2026',
	scores: '11-7, 9-11, 11-4',
	badge: { label: 'Confirmed', variant: 'confirmed' },
	notes: [],
	...overrides
});
const LABEL = 'Matches of the upload';
const open = (rows: MatchTableRow[], label: string | null = null) =>
	render(MatchTable, { label: LABEL, groups: [{ label, rows }] });
const table = () => page.getByRole('table', { name: LABEL });

describe.each([320, 1280])('the table at %ipx', (width) => {
	it('has its columns and cells for a screen reader, and names each value', async () => {
		await page.viewport(width, 800);
		await open([row('a')]);
		for (const name of ['Winners', 'Losers', 'Date', 'Score', 'Status']) {
			await expect.element(table().getByRole('columnheader', { name })).toBeInTheDocument();
		}
		const cells = table().getByRole('row').nth(1).getByRole('cell');
		expect(cells.elements()).toHaveLength(5);
		await expect.element(cells.nth(0)).toHaveTextContent('Winners Tamsin Vale and Oren Quill');
		await expect.element(cells.nth(1)).toHaveTextContent('Losers Bea Marlowe and Kit Ashdown');
		await expect.element(cells.nth(3)).toHaveTextContent('Score 11-7, 9-11, 11-4');
		await expect.element(cells.nth(4).getByText('Confirmed')).toBeVisible();
		const small = cells.nth(0).getByText('Winners').element();
		expect(small.getAttribute('aria-hidden')).toBe('true');
		expect(small.checkVisibility()).toBe(width === 320);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
	});
});

describe('MatchTable', () => {
	it("links the winners' names to the match, named with both teams and the date", async () => {
		await open([row('a')]);
		const link = page.getByRole('link', {
			name: 'Tamsin Vale and Oren Quill beat Bea Marlowe and Kit Ashdown, 14 Nov 2026'
		});
		await expect.element(link).toHaveAttribute('href', row('a').href);
	});

	it('says when a match has no winner, and calls neither team one', async () => {
		await page.viewport(320, 800);
		await open([row('a', { decided: false })]);
		const cell = table().getByRole('row').nth(1).getByRole('cell').first();
		await expect
			.element(cell)
			.toHaveTextContent(
				'No winner: Tamsin Vale and Oren Quill against Bea Marlowe and Kit Ashdown'
			);
		expect(cell.element().textContent).not.toMatch(/Winners|Losers/);
		await expect
			.element(page.getByRole('link'))
			.toHaveAccessibleName(
				'Tamsin Vale and Oren Quill against Bea Marlowe and Kit Ashdown, 14 Nov 2026'
			);
	});

	it('shows plain text for a row with no page, and its notes under it', async () => {
		await open([row('a', { href: null, notes: ['No player has this OPEN player ID.'] })]);
		await expect.element(page.getByRole('link')).not.toBeInTheDocument();
		await expect.element(table().getByText('No player has this OPEN player ID.')).toBeVisible();
	});

	it('heads each group, and has no heading without a label', async () => {
		const screen = await render(MatchTable, {
			label: LABEL,
			groups: [
				{ label: 'Round 1', rows: [row('a')] },
				{ label: 'Final', rows: [row('b')] }
			]
		});
		await expect.element(page.getByRole('rowheader', { name: 'Final' })).toBeVisible();
		expect(page.getByRole('rowheader').elements()).toHaveLength(2);
		await screen.rerender({ groups: [{ label: null, rows: [row('a')] }] });
		await expect.element(page.getByRole('rowheader')).not.toBeInTheDocument();
	});

	it('never breaks a line inside a game or a date', async () => {
		await page.viewport(660, 800);
		await open([row('a', { scores: '11-7, 9-11, 11-4, 10-12, 12-10' })]);
		await expect.element(table()).toBeVisible();
		const lines = (text: string) => {
			const walker = document.createTreeWalker(table().element(), NodeFilter.SHOW_TEXT);
			while (walker.nextNode()) {
				const at = walker.currentNode.textContent!.indexOf(text);
				if (at < 0) continue;
				const range = document.createRange();
				range.setStart(walker.currentNode, at);
				range.setEnd(walker.currentNode, at + text.length);
				return new Set([...range.getClientRects()].map((box) => box.top)).size;
			}
			return 0;
		};
		for (const text of ['11-7', '9-11', '11-4', '10-12', '12-10', '14 Nov 2026']) {
			expect(lines(text), text).toBe(1);
		}
	});

	it('draws 1000 rows', async () => {
		await open(Array.from({ length: 1000 }, (_, n) => row(`m${n}`)));
		await expect.element(table()).toBeVisible();
		expect(table().element().querySelectorAll('tbody tr')).toHaveLength(1000);
	});
});
