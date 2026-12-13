/**
 * Where an organizer reads about the 30-day limit (frontend#616): the CSV upload help, the form
 * that adds one match, and a row of the report. Made-up players.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { DURING, LEAGUE, signInMember } from '../event-match-testing.js';
import { EVENT, sampleResultsFile } from '../testing.js';
import EventMatchAddPage from './event-match-add-page.svelte';
import ResultsReport from './results-report.svelte';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
	vi.mocked(services.findOrganizerEvent).mockResolvedValue(LEAGUE);
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

it('is in the CSV upload help', async () => {
	await render(UploadFormView, { event: EVENT });
	await expect
		.element(
			page.getByText('Upload each match within 30 days of the day it was played.', { exact: true })
		)
		.toBeVisible();
});

it('is in the note on the button that adds a match', async () => {
	await render(EventMatchAddPage, { code: LEAGUE.code });
	await expect
		.element(page.getByRole('button', { name: 'Add the match' }))
		.toHaveAccessibleDescription(
			'Add a match within 30 days of the day it was played. It is recorded as confirmed, and its players are told.'
		);
});

it('is on the row of a report that was too old, by its date column', async () => {
	const message = 'A match must be sent to OPEN within 30 days of the date it was played.';
	const [row] = sampleResultsFile().rows.filter((one) => one.result === 'failed');
	const issues = [{ columns: ['date'], code: 'too_old', message }];
	await render(ResultsReport, { file: sampleResultsFile({ rows: [{ ...row, issues }] }) });
	await expect.element(page.getByText(`date: ${message}`, { exact: true })).toBeVisible();
});
