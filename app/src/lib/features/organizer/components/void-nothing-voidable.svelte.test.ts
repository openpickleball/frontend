/**
 * After a send with no clear answer, the void turned out to be over, and what it left can't be
 * voided by this member. The dialog stayed open with "up to 0 matches" and the send button, while
 * the page behind it already said that nothing can be voided.
 */
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { EventMatch } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import {
	IN_TRIAL,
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
	voidUpload: vi.fn(),
	noteVoidedUpload: vi.fn()
}));
const mocked = vi.mocked(services);

/** The league's last day for changes is 2027-01-13. */
const BEFORE = new Date('2027-01-13T23:59:00Z');
const AFTER = new Date('2027-01-14T00:01:00Z');
const one = (overrides: Partial<EventMatch> = {}) =>
	eventMatch({ code: matchCode('7QK2H9WD3N1'), ...overrides });
const two = (overrides: Partial<EventMatch> = {}) =>
	eventMatch({ code: matchCode('7QK2H9WD3N2'), ...overrides });

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: BEFORE });
	vi.resetAllMocks();
	mocked.findOrganizerEvent.mockResolvedValue(LEAGUE);
	mocked.findEventUpload.mockResolvedValue(uploadSummary());
	mocked.getUploadVoid.mockResolvedValue(null);
	mocked.voidUpload.mockRejectedValue(
		new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} })
	);
});
afterEach(async () => {
	await cleanup();
	session.reset();
	vi.useRealTimers();
});

const dialog = () => page.getByRole('dialog', { name: 'Void this upload?' });
const progress = () => page.getByTestId('void-progress');
const cantTell = () => dialog().getByText(/^We can't tell if the void started/);

/** Sends with no clear answer. The void is over by the next read, and `left` lands on demand. */
async function loseAnswer(before: EventMatch[], left: EventMatch[]) {
	mocked.listUploadMatches.mockResolvedValue(before);
	await render(UploadPage, { code: LEAGUE.code, file: FILE });
	await page.getByRole('button', { name: 'Void this upload' }).click();
	await dialog().getByRole('textbox', { name: 'Reason' }).fill('The wrong file.');
	let land = () => {};
	mocked.listUploadMatches.mockReturnValue(new Promise((resolve) => (land = () => resolve(left))));
	mocked.getUploadVoid.mockResolvedValue(uploadVoid({ total: 2, voided: 1, refused: 1 }));
	await dialog().getByRole('button', { name: 'Void the upload' }).click();
	await expect.element(progress().getByText('1 match voided.')).toBeVisible();
	// The matches are still the old ones, so nothing says yet that none is left.
	await vi.waitFor(() => expect(mocked.listUploadMatches).toHaveBeenCalledTimes(2));
	await expect.element(cantTell()).toBeVisible();
	return () => land();
}

it.each([
	{
		name: 'the trial',
		signIn: () => signInMember(IN_TRIAL),
		before: [one({ status: 'pending' }), two()],
		left: [one({ status: 'voided' }), two()],
		after: BEFORE,
		sentence: /^Your organizer is in its trial/
	},
	{
		name: 'a dispute of a match the member played in',
		signIn: () => signInMember(),
		before: [one(), playedByMember({ status: 'disputed' })],
		left: [one({ status: 'voided' }), playedByMember({ status: 'disputed' })],
		after: BEFORE,
		sentence: /another member of your organizer/
	},
	{
		name: 'the end of the 30 days',
		signIn: () => signInMember(),
		before: [one(), two()],
		left: [one({ status: 'voided' }), two()],
		after: AFTER,
		sentence: /its uploads can no longer be voided/
	}
])('closes the dialog when $name leaves nothing to void', async (state) => {
	state.signIn();
	const land = await loseAnswer(state.before, state.left);
	vi.setSystemTime(state.after);
	land();
	await expect.element(dialog()).not.toBeInTheDocument();
	await expect.element(page.getByText(state.sentence)).toBeVisible();
	await expect.element(progress()).toHaveFocus();
});

it('keeps the dialog open while a match is left that the member can void', async () => {
	signInMember();
	const land = await loseAnswer([one(), two()], [one({ status: 'voided' }), two()]);
	land();
	await expect.element(page.getByTestId('now-voided')).toHaveTextContent('1');
	await expect.element(cantTell()).toBeVisible();
	await expect.element(dialog()).toHaveAccessibleDescription(/^This voids up to 1 match from /);
});
