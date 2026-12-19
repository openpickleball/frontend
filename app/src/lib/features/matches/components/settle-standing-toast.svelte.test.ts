/**
 * What the app says once a dispute is settled, by where the match stands then (plan
 * `organizer-held-matches`, criteria 5 and 6). The holds list is read after the settle. The page
 * leaves without waiting for it, and the toast comes once, for the account that settled.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import SettleSection from './settle-section.svelte';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	resolveDispute: vi.fn(),
	standingAfterSettle: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

type Standing = services.SettledStanding;

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });
const CORRECTED = sampleMatch({
	code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode,
	status: 'confirmed',
	event: EVENT
});

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	session.apply({ status: 'signed_in', email: 'a@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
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
	mocked.findOrganizerDispute.mockResolvedValue(MATCH);
	mocked.resolveDispute.mockImplementation(async (_, outcome) => ({ ...MATCH, status: outcome }));
});
afterEach(() => session.reset());

async function settle(option = /Confirm the score/) {
	await render(SettleSection, { code: MATCH.code, onconflict: () => {} });
	await page.getByRole('button', { name: 'Confirm or void' }).click();
	const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
	await dialog.getByRole('radio', { name: option }).click();
	await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked.');
	await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
}

async function correct() {
	await render(SettleView, { code: MATCH.code, settle: async () => ({ match: CORRECTED }) });
	await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
	await page.getByRole('button', { name: 'Save the correction' }).click();
}

const toasts = () => vi.mocked(toast).mock.calls.map(([text]) => text);

describe.each([
	{
		name: 'a dispute settled as confirmed',
		act: () => settle(),
		code: MATCH.code,
		words: {
			counts: 'Dispute settled. The match counts.',
			held: "Dispute settled. The match is on hold, so it doesn't count yet. See Held matches.",
			unknown: 'Dispute settled. The score is confirmed.'
		}
	},
	{
		name: 'a correction',
		act: correct,
		code: CORRECTED.code,
		words: {
			counts: 'Correction saved. The corrected match counts.',
			held: "Correction saved. The corrected match is on hold, so it doesn't count yet. See Held matches.",
			unknown: 'Correction saved.'
		}
	}
])('$name', ({ act, code, words }) => {
	it.each(['counts', 'held', 'unknown'] as const)(
		'says it once when the match is: %s',
		async (s) => {
			mocked.standingAfterSettle.mockResolvedValue(s);
			await act();
			await expect.poll(toasts).toEqual([words[s]]);
			expect(mocked.standingAfterSettle).toHaveBeenCalledExactlyOnceWith(code);
		}
	);

	it('goes to the Events page before the holds list answers, and says it after', async () => {
		const read = Promise.withResolvers<Standing>();
		mocked.standingAfterSettle.mockReturnValue(read.promise);
		await act();
		await expect.poll(() => vi.mocked(goto).mock.calls).toEqual([['/organizer']]);
		expect(toasts()).toEqual([]);
		read.resolve('held');
		await expect.poll(toasts).toEqual([words.held]);
	});

	it('says nothing to another account that signed in during the read', async () => {
		const read = Promise.withResolvers<Standing>();
		mocked.standingAfterSettle.mockReturnValue(read.promise);
		await act();
		await expect.poll(() => vi.mocked(goto).mock.calls).toEqual([['/organizer']]);
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		read.resolve('counts');
		await new Promise((done) => setTimeout(done, 50));
		expect(toasts()).toEqual([]);
	});
});

it('says that a match was voided without reading the holds list', async () => {
	await settle(/Void the match/);
	await expect.poll(toasts).toEqual(['Dispute settled. The match was voided.']);
	expect(mocked.standingAfterSettle).not.toHaveBeenCalled();
});
