/**
 * Voiding a file that is still being checked. The dialog said "up to N matches" from the rows the
 * page had read, which more rows can pass, and which can be 0.
 */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { EventMatch } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { LEAGUE, eventMatch, signInMember } from '../event-match-testing.js';
import * as services from '../services.js';
import { FILE, uploadSummary } from '../upload-testing.js';
import UploadPage from './upload-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventUpload: vi.fn(),
	listUploadMatches: vi.fn(),
	getUploadVoid: vi.fn()
}));
const mocked = vi.mocked(services);

beforeEach(() => {
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2099-12-14' });
	mocked.findEventUpload.mockResolvedValue(uploadSummary({ status: 'pending', processedAt: null }));
	mocked.getUploadVoid.mockResolvedValue(null);
	signInMember();
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
async function openDialog(matches: EventMatch[]) {
	mocked.listUploadMatches.mockResolvedValue(matches);
	await render(UploadPage, { code: LEAGUE.code, file: FILE });
	await page.getByRole('button', { name: 'Void this upload' }).click();
	await expect.element(dialog()).toBeVisible();
}

it.each([
	['no match yet', []],
	['a match too old to upload again', [eventMatch({ playedOn: '2020-01-01' })]]
])('gives no number of matches, with %s', async (_, matches) => {
	await openDialog(matches);
	await expect
		.element(dialog())
		.toHaveAccessibleDescription(/^This voids the matches recorded so far from the file uploaded /);
	expect(dialog().element().textContent).not.toMatch(/up to|\d+ match|\d+ of these/);
});

it('says that no match is recorded yet', async () => {
	mocked.listUploadMatches.mockResolvedValue([]);
	await render(UploadPage, { code: LEAGUE.code, file: FILE });
	await expect.element(page.getByText('No matches recorded yet.')).toBeVisible();
	await expect.element(page.getByText('This upload recorded no matches.')).not.toBeInTheDocument();
});
