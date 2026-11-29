/**
 * A failed read of the memberships (it leaves them empty and marks them to be read again) is not
 * the member leaving. The Event page must keep the Event and its upload form through it, so an
 * upload on its way still goes to the report, and nothing invites a second upload.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import type { ResultsFile } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { EVENT, pendingFile } from '../testing.js';
import EventPage from './event-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	createResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const MEMBER: OrganizerMembership = {
	organizer: EVENT.organizer,
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
	vi.mocked(services.findOrganizerEvent).mockResolvedValue(EVENT);
});
afterEach(() => session.reset());

it('keeps the form through a failed memberships read, and the upload still opens the report', async () => {
	let answer: (file: ResultsFile) => void = () => undefined;
	vi.mocked(services.createResultsFile).mockImplementation(
		() => new Promise((resolve) => (answer = resolve))
	);
	await render(EventPage, { code: EVENT.code });
	await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent(EVENT.name);
	await page
		.getByLabelText('CSV file')
		.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
	const box = page.getByRole('checkbox', { name: 'Every player in this file is 13 or older.' });
	await box.click();
	await page.getByRole('button', { name: 'Upload results' }).click();
	await vi.waitFor(() => expect(services.createResultsFile).toHaveBeenCalledOnce());

	// The read the two-factor step starts in the background fails.
	session.organizersFailed = true;
	session.organizers = [];
	await new Promise((resolve) => setTimeout(resolve, 100));
	await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent(EVENT.name);
	await expect.element(box).toBeChecked();

	answer(pendingFile());
	await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/organizer/results-files/F-MOCK-0001'));
	expect(services.findOrganizerEvent).toHaveBeenCalledOnce();
});

it('keeps the Event when a later read finds the memberships again', async () => {
	await render(EventPage, { code: EVENT.code });
	await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent(EVENT.name);
	session.organizersFailed = true;
	session.organizers = [];
	await new Promise((resolve) => setTimeout(resolve, 50));
	session.organizersFailed = false;
	session.organizers = [MEMBER];
	await new Promise((resolve) => setTimeout(resolve, 100));
	await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent(EVENT.name);
	expect(services.findOrganizerEvent).toHaveBeenCalledOnce();
});
