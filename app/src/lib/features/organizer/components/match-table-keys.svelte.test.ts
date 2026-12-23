/**
 * Two groups with the same heading, or two equal notes, gave two equal keys, and the page failed.
 * A file can label one row "No label" and leave another without one.
 */
import { page } from 'vitest/browser';
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { LEAGUE, eventMatch, matchCode } from '../event-match-testing.js';
import { uploadGroups } from '../upload-rows.js';
import MatchTable from './match-table.svelte';

const matches = [
	eventMatch({ eventLabel: 'No label' }),
	eventMatch({ code: matchCode('7QK2H9WD3N2') })
];
const headings = () => page.getByRole('rowheader', { name: 'No label' }).elements();

it('shows a file with a label that reads like the heading of the rows without one', async () => {
	await render(MatchTable, { label: 'Matches', groups: uploadGroups(LEAGUE.code, matches) });
	await expect.poll(() => headings().length).toBe(2);
	expect(page.getByRole('link').elements()).toHaveLength(2);
});

it('shows a row with two equal notes', async () => {
	const [group] = uploadGroups(LEAGUE.code, [matches[1]]);
	const rows = group.rows.map((row) => ({ ...row, notes: ['Check the date.', 'Check the date.'] }));
	await render(MatchTable, { label: 'Matches', groups: [{ label: null, rows }] });
	await expect.poll(() => page.getByText('Check the date.').elements().length).toBe(2);
});
