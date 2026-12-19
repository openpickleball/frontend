import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, sampleMatch, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// A match its players reported that an organizer or an app confirmed (frontend#719). It is rated
// only once each team confirmed it, so no toast may say that it counts before that. The services
// are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	confirmMatch: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn(),
	vouchForMatch: vi.fn(),
	withdrawDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const code = () => sampleMatch().code;
const panel = page.getByTestId('status-panel');
const confirmButton = page.getByRole('button', { name: 'Confirm score' });

/** The report, confirmed by the teams in `sides`, in the state the backend gives it for Tamsin. */
const report = (
	sides: { a?: boolean; b?: boolean },
	viewerState: Match['viewerState'],
	overrides: Partial<Match> = {}
) => viewerMatch(sides, { status: 'confirmed', viewerState, ...overrides });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
});

afterEach(() => {
	session.reset();
});

/** The page opens on this match, and every read finds it so. */
async function open(match: Match) {
	matchCache.remember(match);
	mocked.getMatch.mockResolvedValue(match);
	await render(MatchView, { code: code() });
}

const toasts = () => expect.poll(() => vi.mocked(toast).mock.calls.map(([text]) => text));

describe('MatchView on a confirmed report her team has not confirmed', () => {
	it('explains what the rating waits for, confirms, and then shows no panel', async () => {
		mocked.confirmMatch.mockResolvedValue(
			report({ a: true, b: true }, 'confirmed', { viewerDecision: 'confirm' })
		);
		await open(report({ b: true }, 'needs-you'));
		const tags = page.getByTestId('match-tags');
		await expect.element(tags).toHaveTextContent('Needs your confirmation');
		await expect
			.element(
				panel.getByText(
					'The other team confirmed this score, and the match is rated once your team does too.'
				)
			)
			.toBeVisible();

		await confirmButton.click();

		await toasts().toEqual(['Confirmed. The match now counts.']);
		expect(mocked.confirmMatch).toHaveBeenCalledExactlyOnceWith(code());
		await expect.element(panel).not.toBeInTheDocument();
		await expect.element(tags).toHaveTextContent('Confirmed');
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
	});

	it('keeps the panel and says why when the confirm fails', async () => {
		mocked.confirmMatch.mockRejectedValue(
			new AppError({ kind: 'server', status: 500, code: 'x', message: 'Try later.', fields: {} })
		);
		await open(report({ b: true }, 'needs-you'));
		await confirmButton.click();
		await expect.element(panel.getByText('Try later.')).toBeVisible();
		await expect.element(confirmButton).toHaveFocus();
		expect(toast).not.toHaveBeenCalled();
	});
});

describe('the confirm toast never says that the match counts', () => {
	const THANKS = 'Confirmed. Thanks for checking the score.';

	it('while the other team has not confirmed', async () => {
		mocked.confirmMatch.mockResolvedValue(report({ a: true }, 'confirmed'));
		await open(report({}, 'needs-you'));
		await confirmButton.click();
		await toasts().toEqual([THANKS]);
	});

	it.each(['needs-you', 'on-hold'] as const)('while the answer is %s', async (state) => {
		// The page knows of no hold: the holds list did not load.
		mocked.findHold.mockRejectedValue(new Error('offline'));
		mocked.confirmMatch.mockResolvedValue(report({ a: true, b: true }, state));
		await open(report({ b: true }, 'needs-you'));
		await confirmButton.click();
		await toasts().toEqual([THANKS]);
	});

	it('while the page knows of a hold', async () => {
		const held = report({ b: true }, 'needs-you');
		matchCache.rememberHolds([{ match: held, vouched: true }]);
		mocked.findHold.mockResolvedValue({ match: held, vouched: true });
		mocked.confirmMatch.mockResolvedValue(report({ a: true, b: true }, 'confirmed'));
		await open(held);
		await confirmButton.click();
		await toasts().toEqual([THANKS]);
	});
});

describe('the other toasts while a team has not confirmed the report', () => {
	it('says only that the hold ended after the last vouch', async () => {
		const held = report({ b: true }, 'needs-you');
		matchCache.rememberHolds([{ match: held, vouched: false }]);
		mocked.findHold.mockResolvedValue({ match: held, vouched: false });
		await open(held);
		mocked.vouchForMatch.mockImplementation(async () => {
			mocked.findHold.mockResolvedValue(null);
			return held;
		});
		await page.getByRole('button', { name: 'This match really happened' }).click();
		await page.getByRole('button', { name: 'Vouch for match' }).click();
		await toasts().toEqual(['Vouched. The hold has ended.']);
	});

	it('says only that the dispute was withdrawn', async () => {
		mocked.withdrawDispute.mockResolvedValue(
			report({ a: true }, 'confirmed', { viewerDecision: 'withdraw' })
		);
		await open(viewerMatch({ a: true, decision: 'dispute' }, { status: 'disputed' }));
		await page.getByRole('button', { name: 'Withdraw my dispute' }).click();
		await page.getByRole('button', { name: 'Withdraw dispute' }).click();
		await toasts().toEqual(['Dispute withdrawn.']);
	});
});
