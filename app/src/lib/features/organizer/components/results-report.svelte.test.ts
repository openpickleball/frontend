import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { FILE_ERRORS, FILE_ERROR_OTHER, ONLY_GOOD_ROWS } from '../copy.js';
import { EARLIER_MATCH, RECORDED_MATCH, sampleResultsFile } from '../testing.js';
import ResultsReport from './results-report.svelte';

const table = () => page.getByRole('table');
const bodyRows = () => table().getByRole('row').elements().slice(1);

describe('ResultsReport summary', () => {
	it('shows the counts, the game target, the location and what was recorded', async () => {
		await render(ResultsReport, { file: sampleResultsFile({ recorded: 4, duplicates: 2 }) });
		const summary = page.getByRole('region', { name: 'Summary' });
		await expect.element(summary.getByText('Recorded', { exact: true })).toBeVisible();
		await expect.element(summary.getByTestId('count-recorded')).toHaveTextContent('4');
		await expect.element(summary.getByTestId('count-duplicates')).toHaveTextContent('2');
		await expect.element(summary.getByTestId('count-failed')).toHaveTextContent('1');
		await expect.element(summary.getByText('15 points')).toBeVisible();
		await expect.element(summary.getByText('Made-up Courts')).toBeVisible();
		await expect.element(page.getByText(ONLY_GOOD_ROWS)).toBeVisible();
	});

	it.each([
		[{}, ['Game target: 15 points', 'Win by: 2 points', 'Score cap: None']],
		[
			{ gameTarget: 11, winBy: 1, scoreCap: 15 },
			['Game target: 11 points', 'Win by: 1 point', 'Score cap: 15 points']
		]
	])('always shows the three rules, in order: %o', async (rules, shown) => {
		await render(ResultsReport, { file: sampleResultsFile({ ...rules, location: '' }) });
		const summary = page.getByRole('region', { name: 'Summary' });
		await expect.element(summary).toBeVisible();
		const [, facts] = summary.element().querySelectorAll('dl');
		expect(
			[...facts.children].map((item) =>
				[...item.children].map((part) => part.textContent.trim()).join(': ')
			)
		).toEqual(shown);
	});

	it('leaves the location out when the upload set none', async () => {
		await render(ResultsReport, { file: sampleResultsFile({ location: '' }) });
		await expect.element(page.getByText('Location')).not.toBeInTheDocument();
	});
});

it("links to the upload's page, where its matches are", async () => {
	const file = sampleResultsFile();
	await render(ResultsReport, { file });
	await expect
		.element(page.getByRole('link', { name: "See this upload's matches" }))
		.toHaveAttribute('href', `/organizer/events/${file.event}/uploads/${file.code}`);
});

describe('ResultsReport rows', () => {
	it('lists the rows in file order with their number, result, match and details', async () => {
		await render(ResultsReport, { file: sampleResultsFile() });
		await expect.element(table()).toBeVisible();
		const headers = [...table().element().querySelectorAll('th')];
		expect(headers.map((h) => h.textContent?.trim())).toEqual([
			'Row',
			'Result',
			'Match',
			'Details'
		]);
		const rows = bodyRows();
		expect(rows.map((row) => row.querySelector('td')?.textContent?.trim())).toEqual([
			'2',
			'3',
			'5'
		]);
		expect(rows[0].textContent).toContain('Recorded');
		expect(rows[0].textContent).toContain(RECORDED_MATCH);
		expect(rows[0].textContent).toContain(
			"Warning playerA1: This name does not match the player's display name."
		);
		expect(rows[1].textContent).toContain('Duplicate');
		expect(rows[1].textContent).toContain(
			`Whole row: This match was already submitted as ${EARLIER_MATCH}.`
		);
		expect(rows[2].textContent).toContain('Failed');
		expect(rows[2].textContent).toContain('None');
		expect(rows[2].textContent).toContain('date: Enter the date as YYYY-MM-DD.');
		expect(rows[2].textContent).toContain('teamAGame1, teamBGame1: A game cannot end in a tie.');
	});

	it('shows match codes as text, not links', async () => {
		await render(ResultsReport, { file: sampleResultsFile() });
		expect(table().getByRole('link').elements()).toHaveLength(0);
	});

	it('shows issues in the danger color and warnings muted', async () => {
		await render(ResultsReport, { file: sampleResultsFile() });
		const rows = bodyRows();
		expect(rows[2].querySelector('[data-kind="issue"]')?.className).toContain('text-danger');
		expect(rows[0].querySelector('[data-kind="warning"]')?.className).toContain('text-muted');
	});

	it('filters to the failed rows with the toggle, by keyboard', async () => {
		await render(ResultsReport, { file: sampleResultsFile() });
		const toggle = page.getByRole('switch', { name: 'Failed rows only' });
		(toggle.element() as HTMLElement).focus();
		await userEvent.keyboard(' ');
		await expect.element(toggle).toBeChecked();
		expect(bodyRows()).toHaveLength(1);
		expect(bodyRows()[0].textContent).toContain('Failed');
		await userEvent.keyboard(' ');
		expect(bodyRows()).toHaveLength(3);
	});

	it('has no toggle when no row failed', async () => {
		const file = sampleResultsFile();
		await render(ResultsReport, {
			file: { ...file, failed: 0, rows: file.rows.filter((r) => r.result !== 'failed') }
		});
		await expect.element(page.getByRole('switch')).not.toBeInTheDocument();
	});

	it('scrolls sideways inside its own box, which the keyboard can reach', async () => {
		await render(ResultsReport, { file: sampleResultsFile() });
		const box = page.getByRole('region', { name: 'Rows table' });
		await expect.element(box).toHaveClass('overflow-x-auto');
		await expect.element(box).toHaveAttribute('tabindex', '0');
	});

	it('links a fixed upload to the Event page and back to Organize', async () => {
		await render(ResultsReport, { file: sampleResultsFile() });
		await expect
			.element(page.getByRole('link', { name: 'Upload a fixed file' }))
			.toHaveAttribute('href', '/organizer/events/E-SEED-0002#upload-results');
		await expect
			.element(page.getByRole('link', { name: 'Back to Organize' }))
			.toHaveAttribute('href', '/organizer');
	});
});

describe('ResultsReport whole-file failure', () => {
	it.each(Object.entries(FILE_ERRORS))('explains %s in plain words', async (code, text) => {
		await render(ResultsReport, {
			file: sampleResultsFile({ status: 'failed', error: code, rows: [] })
		});
		await expect.element(page.getByRole('alert')).toHaveTextContent(text);
	});

	it('has a plain message for any other code', async () => {
		await render(ResultsReport, {
			file: sampleResultsFile({ status: 'failed', error: 'something_new', rows: [] })
		});
		await expect.element(page.getByRole('alert')).toHaveTextContent(FILE_ERROR_OTHER);
	});

	it('still shows the rows processed before it stopped', async () => {
		await render(ResultsReport, {
			file: sampleResultsFile({ status: 'failed', error: 'voided' })
		});
		// The organizer's member or an OPEN moderator can have voided it, so it names neither.
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent(
				"This upload's matches were voided while the file was still being checked, so the rest of it wasn't recorded."
			);
		expect(bodyRows()).toHaveLength(3);
	});
});

describe('ResultsReport privacy', () => {
	it('shows none of the names or player IDs of the file it reports on', async () => {
		// A made-up file. The report only has what `ResultsFileOut` gives, which never repeats a cell.
		const csv = [
			'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1',
			'S,RALLY,Made-up Round,2026-10-10,Pat Example,P-4RWN-8TQX,,,Sam Sample,P-9HJD-3XKD,,,11,7'
		].join('\n');
		await render(ResultsReport, { file: sampleResultsFile() });
		const text = document.body.textContent ?? '';
		for (const value of [
			'Pat Example',
			'Sam Sample',
			'P-4RWN-8TQX',
			'P-9HJD-3XKD',
			'Made-up Round'
		]) {
			expect(csv).toContain(value);
			expect(text).not.toContain(value);
		}
	});
});
