import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// A's action is refused after B signed in, with the page still open. The refusal is A's, so it
// starts no read as B, says nothing to B, and leaves B's own read of the match alone.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	confirmMatch: vi.fn(),
	disputeMatch: vi.fn(),
	findHold: vi.fn(),
	getMatch: vi.fn(),
	vouchForMatch: vi.fn(),
	withdrawDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const refusal = (kind: AppErrorKind, status: number) =>
	new AppError({ kind, status, code: kind, message: 'No.', fields: {} });

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${myCode.code}` : null));
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
});
afterEach(() => session.reset());

const confirmed = viewerMatch({ decision: 'confirm' }, { status: 'confirmed', canDispute: true });

const CASES = [
	{
		action: 'confirm',
		service: mocked.confirmMatch,
		match: viewerMatch({ b: true }),
		button: 'Confirm score',
		send: null
	},
	{
		action: 'dispute',
		service: mocked.disputeMatch,
		match: confirmed,
		button: 'Dispute',
		send: 'Dispute match'
	},
	{
		action: 'withdraw',
		service: mocked.withdrawDispute,
		match: viewerMatch({ decision: 'dispute' }, { status: 'disputed' }),
		button: 'Withdraw my dispute',
		send: 'Withdraw dispute'
	},
	{
		action: 'vouch',
		service: mocked.vouchForMatch,
		match: confirmed,
		button: 'This match really happened',
		send: 'Vouch for match'
	}
];

describe('MatchView when an action is refused after the account changed', () => {
	it.each(CASES)('leaves the next account alone after a refused $action', async (one) => {
		const { action, service, match, button, send } = one;
		const refused = Promise.withResolvers<Match>();
		service.mockReturnValue(refused.promise);
		mocked.getMatch.mockResolvedValue(match);
		matchCache.remember(match);
		if (action === 'vouch') {
			const hold = { match, vouched: false };
			matchCache.rememberHolds([hold]);
			mocked.findHold.mockResolvedValue(hold);
		}
		await render(MatchView, { code: match.code });
		await page.getByRole('button', { name: button }).click();
		if (send) await page.getByRole('alertdialog').getByRole('button', { name: send }).click();
		await expect.poll(() => service.mock.calls.length).toBe(1);

		// B signs in, and the page reads the match for B. Any read after that one is not B's.
		const forB = Promise.withResolvers<Match>();
		const before = mocked.getMatch.mock.calls.length;
		mocked.findHold.mockResolvedValue(null);
		mocked.getMatch.mockReturnValueOnce(forB.promise).mockRejectedValue(refusal('server', 500));
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		session.organizers = [];
		myCode.code = KIT;
		myCode.status = 'ready';
		await expect.poll(() => mocked.getMatch.mock.calls.length).toBe(before + 1);

		refused.reject(refusal('conflict', 409));
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(mocked.getMatch.mock.calls.length).toBe(before + 1);
		forB.resolve({ ...match, viewerSide: 'b' });

		await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
		await expect.element(page.getByText('Loading the match…')).not.toBeInTheDocument();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(toast).not.toHaveBeenCalled();
	});
});
