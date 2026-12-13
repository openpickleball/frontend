/**
 * Review round 1 on the match page's settle path:
 * - A read keeps what the page knew about settling: no "Event organizer" report flash for a
 *   member while settleability is unknown, and a failed disputes read keeps the earlier answer.
 * - A failed disputes read after a 404 shows the error state with Try again, not "not found".
 * - The "no longer disputed" text belongs to one code, and goes when the page moves on.
 * - A member without two-factor who reaches a match they can't read is told how to settle.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import MatchView from './match-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	getMatch: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	resolveDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const ORGANIZER = 'O-TEST-0001';
const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: ORGANIZER };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });
const appError = (kind: AppError['kind'], status: number | null) =>
	new AppError({ kind, status, code: kind, message: 'x', fields: {} });
const notFound = appError('not_found', 404);

const settleSection = () => page.getByRole('region', { name: 'Settle this dispute' });
const reportSection = () => page.getByRole('region', { name: 'Event organizer' });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: ORGANIZER,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
	myCode.code = KIT;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
});
afterEach(() => session.reset());

/** A promise the test answers by hand. */
function later<T>() {
	let answer: (value: T) => void = () => {};
	const promise = new Promise<T>((done) => (answer = done));
	return { promise, answer };
}

describe('MatchView settle, round 1', () => {
	it('shows neither section for a member while it is not known whether they may settle', async () => {
		matchCache.remember(MATCH);
		const read = later<Match>();
		mocked.getMatch.mockReturnValue(read.promise);
		const found = later<Match | null>();
		mocked.findOrganizerDispute.mockReturnValue(found.promise);
		await render(MatchView, { code: MATCH.code });
		await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
		await expect.element(reportSection()).not.toBeInTheDocument();
		await expect.element(settleSection()).not.toBeInTheDocument();
		read.answer(MATCH);
		await vi.waitFor(() => expect(mocked.findOrganizerDispute).toHaveBeenCalled());
		await expect.element(reportSection()).not.toBeInTheDocument();
		found.answer(MATCH);
		await expect.element(settleSection()).toBeVisible();
		await expect.element(reportSection()).not.toBeInTheDocument();
	});

	it('keeps the settle section through a reread whose disputes read fails', async () => {
		mocked.getMatch.mockResolvedValue(MATCH);
		mocked.findOrganizerDispute.mockResolvedValueOnce(MATCH);
		mocked.resolveDispute.mockRejectedValue(appError('conflict', 409));
		await render(MatchView, { code: MATCH.code });
		await expect.element(settleSection()).toBeVisible();
		// The 409 reads the match again. This time the disputes read fails.
		const reread = later<Match>();
		mocked.getMatch.mockReturnValue(reread.promise);
		mocked.findOrganizerDispute.mockRejectedValue(appError('network', null));
		await settleSection().getByRole('button', { name: 'Confirm or void' }).click();
		const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
		await dialog.getByRole('radio', { name: /Confirm the score/ }).click();
		await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked.');
		await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
		await expect.element(dialog).not.toBeInTheDocument();
		await expect.element(settleSection()).toBeVisible();
		await expect.element(reportSection()).not.toBeInTheDocument();
		reread.answer(MATCH);
		await vi.waitFor(() => expect(mocked.getMatch).toHaveBeenCalledTimes(2));
		await new Promise((done) => setTimeout(done, 100));
		await expect.element(settleSection()).toBeVisible();
		await expect.element(reportSection()).not.toBeInTheDocument();
	});

	it('shows the error state with Try again when the disputes read fails after a 404', async () => {
		mocked.getMatch.mockRejectedValue(notFound);
		mocked.findOrganizerDispute.mockRejectedValue(appError('network', null));
		await render(MatchView, { code: MATCH.code });
		await expect.element(page.getByText("This match didn't load.")).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expect
			.element(page.getByRole('heading', { name: "We couldn't find this match" }))
			.not.toBeInTheDocument();
	});

	it('drops the "no longer disputed" text when the page moves to another match', async () => {
		mocked.getMatch.mockRejectedValue(notFound);
		mocked.findOrganizerDispute.mockResolvedValueOnce(MATCH).mockResolvedValue(null);
		mocked.resolveDispute.mockRejectedValue(appError('conflict', 409));
		const screen = await render(MatchView, { code: MATCH.code });
		await settleSection().getByRole('button', { name: 'Confirm or void' }).click();
		const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
		await dialog.getByRole('radio', { name: /Confirm the score/ }).click();
		await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked.');
		await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
		const gone = page.getByRole('heading', {
			name: 'This match is no longer disputed, so there is nothing to settle.'
		});
		await expect.element(gone).toBeVisible();
		await screen.rerender({ code: buildCode('match', 'H2ZA6TQN4CJ') as MatchCode });
		await expect
			.element(page.getByRole('heading', { name: "We couldn't find this match" }))
			.toBeVisible();
		await screen.rerender({ code: MATCH.code });
		await expect
			.element(page.getByRole('heading', { name: "We couldn't find this match" }))
			.toBeVisible();
		await expect.element(gone).not.toBeInTheDocument();
	});

	it('tells a member without two-factor how to settle a match they can not read', async () => {
		session.mfaEnrolled = false;
		mocked.getMatch.mockRejectedValue(notFound);
		await render(MatchView, { code: MATCH.code });
		await expect
			.element(page.getByRole('heading', { name: "We couldn't find this match" }))
			.toBeVisible();
		await expect
			.element(
				page.getByText("To settle a dispute on your event's match, you need two-factor sign-in.")
			)
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
	});

	it('says nothing about two-factor to a player who is no member', async () => {
		session.organizers = [];
		session.mfaEnrolled = false;
		mocked.getMatch.mockRejectedValue(notFound);
		await render(MatchView, { code: MATCH.code });
		await expect
			.element(page.getByRole('heading', { name: "We couldn't find this match" }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Set up two-factor' }))
			.not.toBeInTheDocument();
	});
});
