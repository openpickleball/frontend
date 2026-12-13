import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { DISPUTE_USED } from '../status.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

// The route keeps this component when the address changes, so an action and its dialog belong to
// the match the player acted on, not to the one on the page. The services are stand-ins.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	disputeMatch: vi.fn(),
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

const A = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const B = buildCode('match', 'FXD00000001') as MatchCode;
const confirmed = (code: MatchCode, overrides: Partial<Match> = {}) =>
	viewerMatch(
		{ a: true, b: true, decision: 'confirm' },
		{ status: 'confirmed', code, ...overrides }
	);
const disputed = (code: MatchCode) =>
	viewerMatch({ a: true, b: true, decision: 'dispute' }, { status: 'disputed', code });
const held = (code: MatchCode) => confirmed(code, { viewerState: 'needs-you' });

const conflict = new AppError({
	kind: 'conflict',
	status: 409,
	code: 'conflict',
	message: 'Conflict.',
	fields: {}
});

/** Both matches are cached, and a read finds each as it is here. */
function have(...matches: Match[]) {
	matchCache.rememberAll(matches);
	mocked.getMatch.mockImplementation(async (code) => matches.find((m) => m.code === code)!);
}

/** The holds list has these matches, none vouched for by the viewer. */
function hold(...matches: Match[]) {
	const holds = matches.map((match) => ({ match, vouched: false }));
	matchCache.rememberHolds(holds);
	mocked.findHold.mockImplementation(
		async (code) => holds.find((found) => found.match.code === code) ?? null
	);
}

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

const dialog = page.getByRole('alertdialog');
const disputeButton = page.getByRole('button', { name: 'Dispute', exact: true });

async function press(open: string, act: string) {
	await page.getByRole('button', { name: open, exact: true }).click();
	await dialog.getByRole('button', { name: act, exact: true }).click();
	await expect.element(dialog).not.toBeInTheDocument();
}

const showing = (code: MatchCode) =>
	expect
		.element(page.getByRole('region', { name: 'Details' }).getByText(code, { exact: true }))
		.toBeVisible();

describe('MatchView when the player comes back to the match', () => {
	for (const [label, settle] of [
		['failed', (done: PromiseWithResolvers<Match>) => done.reject(new Error('network'))],
		['used', (done: PromiseWithResolvers<Match>) => done.resolve(confirmed(A))]
	] as const) {
		it(`says why a ${label} dispute did nothing next to the button that has focus`, async () => {
			have(confirmed(A), confirmed(B));
			const done = Promise.withResolvers<Match>();
			mocked.disputeMatch.mockReturnValue(done.promise);
			const screen = await render(MatchView, { code: A });
			await press('Dispute', 'Dispute match');
			await screen.rerender({ code: B });
			await showing(B);
			await screen.rerender({ code: A });
			await showing(A);

			settle(done);

			const section = page.getByRole('region', { name: 'Something wrong?' });
			await expect.element(section.getByRole('alert')).toBeVisible();
			await expect.element(disputeButton).toHaveFocus();
			await expect.element(page.getByTestId('status-panel')).not.toBeInTheDocument();
		});
	}
});

describe('MatchView with a dialog open when the match changes', () => {
	for (const [label, match, open] of [
		['dispute', confirmed, 'Dispute'],
		['withdraw', disputed, 'Withdraw my dispute'],
		['vouch', held, 'This match really happened']
	] as const) {
		it(`closes the ${label} dialog, sends nothing, and puts focus on the next match`, async () => {
			have(match(A), match(B));
			if (label === 'vouch') hold(match(A), match(B));
			const screen = await render(MatchView, { code: A });
			await page.getByRole('button', { name: open, exact: true }).click();
			await expect.element(dialog).toBeVisible();

			await screen.rerender({ code: B });

			await expect.element(dialog).not.toBeInTheDocument();
			await showing(B);
			await expect
				.poll(() => document.activeElement?.id)
				.toBe(label === 'dispute' ? 'match-title' : 'status-heading');
			expect(mocked.disputeMatch).not.toHaveBeenCalled();
			expect(mocked.withdrawDispute).not.toHaveBeenCalled();
			expect(mocked.vouchForMatch).not.toHaveBeenCalled();
		});
	}

	it('closes it when the next match still has to load, and the next dispute works', async () => {
		matchCache.rememberAll([confirmed(A)]);
		const read = Promise.withResolvers<Match>();
		mocked.getMatch.mockImplementation(async (code) => (code === A ? confirmed(A) : read.promise));
		mocked.disputeMatch.mockResolvedValue(confirmed(B));
		const screen = await render(MatchView, { code: A });
		await disputeButton.click();
		await expect.element(dialog).toBeVisible();

		await screen.rerender({ code: B });
		await expect.element(page.getByText('Loading the match…')).toBeInTheDocument();
		read.resolve(confirmed(B));
		await showing(B);
		await expect.element(dialog).not.toBeInTheDocument();
		expect(mocked.disputeMatch).not.toHaveBeenCalled();

		await press('Dispute', 'Dispute match');
		expect(mocked.disputeMatch).toHaveBeenCalledExactlyOnceWith(B);
		await expect.element(page.getByText(DISPUTE_USED)).toBeVisible();
		await expect.element(disputeButton).toHaveFocus();
	});
});

describe('MatchView when an answer comes on the next match', () => {
	it('says whether the hold of the vouched match ended, not of the next one', async () => {
		have(held(A), confirmed(B));
		hold(held(A));
		const done = Promise.withResolvers<Match>();
		mocked.vouchForMatch.mockReturnValue(done.promise);
		const screen = await render(MatchView, { code: A });
		await press('This match really happened', 'Vouch for match');
		await screen.rerender({ code: B });
		await showing(B);

		done.resolve(held(A));

		await expect
			.poll(() => vi.mocked(toast).mock.calls)
			.toEqual([['Vouched. The hold ends once the others vouch too.']]);
	});

	it('looks at the hold of the withdrawn match, not of the next one', async () => {
		have(disputed(A), confirmed(B));
		hold(disputed(A));
		const done = Promise.withResolvers<Match>();
		mocked.withdrawDispute.mockReturnValue(done.promise);
		const screen = await render(MatchView, { code: A });
		await press('Withdraw my dispute', 'Withdraw dispute');
		await screen.rerender({ code: B });
		await showing(B);

		done.resolve(confirmed(A));

		await expect.poll(() => vi.mocked(toast).mock.calls).toEqual([['Dispute withdrawn.']]);
	});

	it('does not say the next match changed when the reread after a 409 comes late', async () => {
		have(confirmed(A), confirmed(B));
		const screen = await render(MatchView, { code: A });
		await showing(A);
		const reread = Promise.withResolvers<Match>();
		mocked.getMatch.mockImplementation(async (code) =>
			code === A ? reread.promise : confirmed(B)
		);
		mocked.disputeMatch.mockRejectedValue(conflict);
		const before = mocked.getMatch.mock.calls.length;
		await press('Dispute', 'Dispute match');
		await expect.poll(() => mocked.getMatch.mock.calls.length).toBe(before + 1);
		await screen.rerender({ code: B });
		await showing(B);

		reread.resolve(confirmed(A, { status: 'voided', viewerState: 'voided' }));

		await expect.element(disputeButton).toHaveAttribute('aria-disabled', 'false');
		expect(toast).not.toHaveBeenCalled();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});
});
