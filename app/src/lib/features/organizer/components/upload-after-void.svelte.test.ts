/**
 * After a void, whoever started it, the upload page shows the matches as they are now, and the
 * member's own copies and the bell follow. They stayed stale when the void was over before the app
 * read of it, when it ended before the first load landed, and when the reload after it failed.
 */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { EventMatch, UploadSummary } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { matchCache, needsYou, ownerKey } from '#lib/features/matches/index.js';
import {
	LEAGUE,
	eventMatch,
	matchCode,
	playedByMember,
	signInMember
} from '../event-match-testing.js';
import * as services from '../services.js';
import { FILE, uploadSummary, uploadVoid } from '../upload-testing.js';
import UploadPage from './upload-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventUpload: vi.fn(),
	listUploadMatches: vi.fn(),
	getUploadVoid: vi.fn(),
	voidUpload: vi.fn()
}));
const mocked = vi.mocked(services);

const own = playedByMember();
const ownVoided = playedByMember({ status: 'voided' });
const other = eventMatch({ code: matchCode('7QK2H9WD3N2') });
const running = uploadVoid({ status: 'running', total: 1, voided: 0, finishedAt: null });
const finished = uploadVoid({ total: 1, voided: 1 });
const checking = uploadSummary({ status: 'pending', processedAt: null });
const failure = (kind: 'conflict' | 'server') =>
	new AppError({ kind, status: null, code: kind, message: 'x', fields: {} });

function answers(matches: EventMatch[], upload: UploadSummary = uploadSummary()) {
	mocked.findEventUpload.mockResolvedValue(upload);
	mocked.listUploadMatches.mockResolvedValue(matches);
}
let refresh: MockInstance<typeof needsYou.refresh>;

beforeEach(() => {
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue({ ...LEAGUE, endDate: '2099-12-14' });
	mocked.getUploadVoid.mockResolvedValue(null);
	refresh = vi.spyOn(needsYou, 'refresh').mockResolvedValue(undefined);
	signInMember();
	matchCache.setOwnerSource(() => ownerKey(session.email, own.teamB.players[0].code));
	matchCache.remember(own);
});
afterEach(async () => {
	await cleanup();
	refresh.mockRestore();
	matchCache.reset();
	matchCache.setOwnerSource(() => null);
	session.reset();
});

const open = () => render(UploadPage, { code: LEAGUE.code, file: FILE });
const control = () => page.getByRole('button', { name: 'Void this upload' });
const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
const progress = () => page.getByTestId('void-progress');
const nowVoided = () => page.getByTestId('now-voided');

it("follows another member's void that was over when the app read of it", async () => {
	answers([own]);
	await open();
	await control().click();
	mocked.voidUpload.mockRejectedValue(failure('conflict'));
	mocked.getUploadVoid.mockResolvedValue(finished);
	answers([ownVoided]);
	await dialog().getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
	await dialog().getByRole('button', { name: 'Void the upload' }).click();
	await dialog().getByRole('button', { name: 'Close' }).first().click();
	await expect.element(progress().getByText('1 match voided.')).toBeVisible();
	await expect.element(nowVoided()).toHaveTextContent('1');
	expect(matchCache.get(own.code)).toBeUndefined();
	expect(refresh).toHaveBeenCalled();
});

it('drops an old copy when the void ended before the first load landed', async () => {
	let land: (upload: UploadSummary) => void = () => {};
	answers([ownVoided]);
	mocked.findEventUpload.mockReturnValue(new Promise((resolve) => (land = resolve)));
	mocked.getUploadVoid.mockResolvedValueOnce(running).mockResolvedValue(finished);
	await open();
	await vi.waitFor(() => expect(mocked.getUploadVoid).toHaveBeenCalledTimes(2), 10_000);
	land(uploadSummary());
	await expect.element(nowVoided()).toHaveTextContent('1');
	expect(matchCache.get(own.code)).toBeUndefined();
	expect(refresh).toHaveBeenCalled();
});

it('drops an old copy when the reload after the void worked only on Try again', async () => {
	answers([other], checking);
	mocked.getUploadVoid.mockResolvedValueOnce(running).mockResolvedValue(finished);
	await open();
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	mocked.findEventUpload.mockRejectedValue(failure('server'));
	await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
	answers([{ ...other, status: 'voided' }, ownVoided], uploadSummary({ status: 'failed' }));
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect.element(nowVoided()).toHaveTextContent('2');
	expect(matchCache.get(own.code)).toBeUndefined();
	expect(refresh).toHaveBeenCalled();
});

it('finds the void of a file still being checked on Check again', async () => {
	answers([other], checking);
	await open();
	await expect.element(control()).toBeVisible();
	mocked.getUploadVoid.mockResolvedValue(running);
	await page.getByRole('button', { name: 'Check again' }).click();
	await expect.element(progress().getByText('0 of 1 match done.')).toBeVisible();
	await expect.element(control()).not.toBeInTheDocument();
});
