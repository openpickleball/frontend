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
import { TAMSIN, viewerMatch, voidedMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// A refused action reads the match again. When the account changes while that read is out, what it
// finds is the old account's: it goes in no cache of the new one's, and says nothing to it.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	disputeMatch: vi.fn(),
	disputeVoid: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn(),
	withdrawVoidDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const conflict = new AppError({
	kind: 'conflict',
	status: 409,
	code: 'conflict',
	message: 'No.',
	fields: {}
});
const open = { open: true, endsOn: '2027-01-11', canDisputeUntil: null } as const;

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => (session.email ? `${session.email}|${TAMSIN}` : null));
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
	mocked.disputeMatch.mockRejectedValue(conflict);
	mocked.disputeVoid.mockRejectedValue(conflict);
	mocked.withdrawVoidDispute.mockRejectedValue(conflict);
});
afterEach(() => session.reset());

const confirmed = viewerMatch({ decision: 'confirm' }, { status: 'confirmed', canDispute: true });

const CASES: { name: string; button: string; send: string; before: Match; after: Match }[] = [
	{
		name: 'a dispute of a void',
		button: 'Dispute this void',
		send: 'Dispute void',
		before: voidedMatch(),
		after: voidedMatch({ ...open, mine: 'open' })
	},
	{
		name: 'a withdrawal from a void dispute',
		button: 'Withdraw my dispute',
		send: 'Withdraw dispute',
		before: voidedMatch({ ...open, mine: 'open' }),
		after: voidedMatch({ outcome: 'upheld', mine: 'closed', canDisputeUntil: null })
	},
	{
		name: 'a dispute of a match',
		button: 'Dispute',
		send: 'Dispute match',
		before: confirmed,
		after: { ...confirmed, status: 'voided', canDispute: false }
	}
];

describe('MatchView when the account changes while a refused action reads the match again', () => {
	it.each(CASES)('drops what it read after $name', async ({ button, send, before, after }) => {
		mocked.getMatch.mockResolvedValue(before);
		matchCache.remember(before);
		await render(MatchView, { code: before.code });
		await expect.poll(() => mocked.getMatch.mock.calls.length).toBe(1);
		const reread = Promise.withResolvers<Match>();
		mocked.getMatch.mockReturnValue(reread.promise);
		await page.getByRole('button', { name: button }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: send }).click();
		await expect.poll(() => mocked.getMatch.mock.calls.length).toBe(2);

		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		reread.resolve(after);
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(matchCache.get(before.code)).toBeUndefined();
		expect(toast).not.toHaveBeenCalled();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});
});
